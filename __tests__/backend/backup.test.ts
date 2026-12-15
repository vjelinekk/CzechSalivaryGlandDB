import fs from 'fs'
import os from 'os'
import path from 'path'
import { DatabaseSync } from 'node:sqlite'
import { app, dialog } from 'electron'
import {
    createBackup,
    restoreBackup,
} from '../../src/backend/services/backupService'
import {
    getStudies,
    insertStudy,
} from '../../src/backend/repositories/studyRepository'
import {
    getMLPrediction,
    saveMLModel,
    saveMLPrediction,
} from '../../src/backend/repositories/mlRepository'
import { getPatientStaging } from '../../src/backend/repositories/tnmRepository'
import {
    getPatient,
    getPatientsByType,
    savePatientWithStudies,
} from '../../src/backend/services/patientService'
import { setEncryptionKey } from '../../src/backend/utils/encryption'
import { FormType } from '../../src/backend/constants'
import { closeDb } from '../../src/backend/dbManager'
import { StudyTypeEnum } from '../../src/ipc/dtos/enums/StudyTypeEnum'
import { RestoreRejectionReason } from '../../src/ipc/dtos/RestoreBackupResultDto'
import { DB_V3_0_4 } from '../fixtures/dbV304'
import { DB_V3_0_9, DB_V3_0_9_KEY } from '../fixtures/dbV309'
import { fullPatient, TNM9 } from '../fixtures/syntheticPatients'
import {
    checkIntegrity,
    describeSchema,
    dumpContents,
} from './helpers/sqliteInspector'
import { closeTempDb, openTempDb } from './helpers/tempDb'

// The backup service finds the database through the application path.
jest.mock('electron', () => ({
    app: { getAppPath: jest.fn(), isPackaged: false },
    dialog: { showSaveDialog: jest.fn(), showOpenDialog: jest.fn() },
}))

let dbPath: string
let workDir: string

const openFreshDb = async () => {
    dbPath = await openTempDb()
    jest.mocked(app.getAppPath).mockReturnValue(path.dirname(dbPath))
}

const openAppDb = async () => {
    await openFreshDb()
    workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'csgdb-backup-'))
}

const closeAppDb = async () => {
    await closeTempDb(dbPath)
    fs.rmSync(workDir, { recursive: true, force: true })
}

const backUpTo = async (backupPath: string) => {
    jest.mocked(dialog.showSaveDialog).mockResolvedValue({
        canceled: false,
        filePath: backupPath,
    })
    await createBackup()
}

const restoreFrom = async (backupPath: string) => {
    jest.mocked(dialog.showOpenDialog).mockResolvedValue({
        canceled: false,
        filePaths: [backupPath],
    })
    return restoreBackup()
}

const insertStudyNamed = (name: string) =>
    insertStudy({ nazev_studie: name, typ_studie: StudyTypeEnum.special })

const studyNames = (file: string) =>
    dumpContents(file).study.map((study) => study.study_name)

describe('creating a backup', () => {
    beforeEach(openAppDb)
    afterEach(closeAppDb)

    test('saves an intact database with the same schema and data', async () => {
        await insertStudyNamed('Synthetic study')
        const backupPath = path.join(workDir, 'backup.sqlite')

        await backUpTo(backupPath)

        expect(checkIntegrity(backupPath)).toBe('ok')
        expect(studyNames(backupPath)).toEqual(['Synthetic study'])
        expect(dumpContents(backupPath)).toEqual(dumpContents(dbPath))
        expect(describeSchema(backupPath)).toEqual(describeSchema(dbPath))
    })

    test('fails when the file to overwrite is not a database', async () => {
        const file = path.join(workDir, 'text.sqlite')
        fs.writeFileSync(file, 'not a database '.repeat(1000))

        await expect(backUpTo(file)).rejects.toThrow('not a database')
    })
})

// SQLite keeps its page cache while bytes 24–39 of the file header (the
// file change counter, page count and freelist) stay the same. The backup
// below differs from the live database only in content, so a restore that
// copies the file under an open connection reads stale pages every time.
describe('restoring a backup with the same file change counter', () => {
    const TRANSACTIONS = 3
    const BACKUP_STUDIES = [
        'Shared study',
        'Backup study 1',
        'Backup study 2',
        'Backup study 3',
    ]
    let backupPath: string

    const cacheHeader = (file: string) =>
        fs.readFileSync(file).subarray(24, 40).toString('hex')

    beforeAll(async () => {
        await openAppDb()
        await insertStudyNamed('Shared study')
        backupPath = path.join(workDir, 'backup.sqlite')
        fs.copyFileSync(dbPath, backupPath)

        const backup = new DatabaseSync(backupPath)
        for (let i = 1; i <= TRANSACTIONS; i++) {
            backup
                .prepare(
                    'INSERT INTO study (study_name, study_type) VALUES (?, ?)'
                )
                .run(`Backup study ${i}`, StudyTypeEnum.special)
        }
        backup.close()
        for (let i = 1; i <= TRANSACTIONS; i++) {
            await insertStudyNamed(`Live study ${i}`)
        }
    })

    afterAll(closeAppDb)

    test('the database and the backup differ only in content', () => {
        expect(cacheHeader(dbPath)).toBe(cacheHeader(backupPath))
        expect(studyNames(dbPath)).toEqual([
            'Shared study',
            'Live study 1',
            'Live study 2',
            'Live study 3',
        ])
        expect(studyNames(backupPath)).toEqual(BACKUP_STUDIES)
    })

    test('reads the restored data and keeps it after the next write', async () => {
        await restoreFrom(backupPath)

        expect((await getStudies()).map((study) => study.nazev_studie)).toEqual(
            BACKUP_STUDIES
        )

        await insertStudyNamed('Study after restore')
        await closeDb()

        expect(studyNames(dbPath)).toEqual([
            ...BACKUP_STUDIES,
            'Study after restore',
        ])
    })
})

describe('restoring a backup', () => {
    beforeEach(async () => {
        setEncryptionKey('')
        await openAppDb()
    })

    afterEach(closeAppDb)

    test('brings back patients, studies, staging and ML predictions', async () => {
        const study = {
            nazev_studie: 'Synthetic study',
            typ_studie: StudyTypeEnum.special,
        }
        const studyId = await insertStudy(study)
        const patientId = await savePatientWithStudies(
            fullPatient(FormType.parotidMalignant, { prijmeni: 'Restored' }),
            [{ ...study, id: studyId }]
        )
        const prediction = {
            id_patient: patientId,
            id_model: await saveMLModel({
                model_path: 'synthetic.joblib',
                model_type: 'overall_survival',
                algorithm: 'rsf',
                c_index: 0.71,
                bootstrap_c_index: 0.69,
                bootstrap_c_index_std: 0.02,
                n_samples: 120,
                n_events: 45,
                training_date: '2026-01-15T10:00:00.000Z',
                feature_names: '["age"]',
            }),
            model_type: 'overall_survival' as const,
            algorithm: 'rsf' as const,
            risk_score: 0.42,
            result_json: '{"risk_score":0.42}',
            calculation_date: '2026-02-01T08:00:00.000Z',
        }
        await saveMLPrediction(prediction)
        const savedPatient = await getPatient(patientId)
        const savedContents = dumpContents(dbPath)
        const backupPath = path.join(workDir, 'backup.sqlite')
        await backUpTo(backupPath)
        await closeTempDb(dbPath)
        await openFreshDb()
        await insertStudyNamed('Study replaced by the restore')

        const result = await restoreFrom(backupPath)

        expect(result).toEqual({ status: 'restored' })
        expect(await getPatient(patientId)).toEqual(savedPatient)
        expect(savedPatient.prijmeni).toBe('Restored')
        expect(await getStudies()).toEqual([
            expect.objectContaining({ nazev_studie: 'Synthetic study' }),
        ])
        expect(await getPatientStaging(patientId)).toEqual(
            expect.objectContaining({
                clinical_t_id: TNM9.T3,
                pathological_t_id: TNM9.T4,
            })
        )
        expect(
            await getMLPrediction(patientId, 'overall_survival', 'rsf')
        ).toEqual(expect.objectContaining(prediction))
        expect(dumpContents(dbPath)).toEqual(savedContents)
        expect(checkIntegrity(dbPath)).toBe('ok')
    })

    test('accepts a backup from v3.0.9', async () => {
        setEncryptionKey(DB_V3_0_9_KEY)

        const result = await restoreFrom(DB_V3_0_9)

        expect(result).toEqual({ status: 'restored' })
        expect(dumpContents(dbPath)).toEqual(dumpContents(DB_V3_0_9))
        expect(
            await getPatientsByType(FormType.submandibularMalignant)
        ).toHaveLength(1)
    })

    test('keeps the database usable when the restore fails', async () => {
        await insertStudyNamed('Live study')

        // The database cannot be overwritten while it is also the source.
        await expect(restoreFrom(dbPath)).rejects.toThrow()

        await insertStudyNamed('Study after the failure')
        expect(studyNames(dbPath)).toEqual([
            'Live study',
            'Study after the failure',
        ])
        expect(checkIntegrity(dbPath)).toBe('ok')
    })

    test('changes nothing when the dialog is canceled', async () => {
        await insertStudyNamed('Live study')
        const before = fs.readFileSync(dbPath)
        jest.mocked(dialog.showOpenDialog).mockResolvedValue({
            canceled: true,
            filePaths: [],
        })

        const result = await restoreBackup()

        expect(result).toEqual({ status: 'canceled' })
        expect(fs.readFileSync(dbPath)).toEqual(before)
    })
})

describe('rejecting a backup', () => {
    beforeEach(async () => {
        jest.spyOn(console, 'error').mockImplementation()
        await openAppDb()
        await insertStudyNamed('Live study')
    })

    afterEach(async () => {
        jest.mocked(console.error).mockRestore()
        await closeAppDb()
    })

    const createFile = (name: string, content: Buffer | string) => {
        const file = path.join(workDir, name)
        fs.writeFileSync(file, content)
        return file
    }

    const expectRejected = async (
        file: string,
        reason: RestoreRejectionReason
    ) => {
        const before = fs.readFileSync(dbPath)

        const result = await restoreFrom(file)

        expect(result).toEqual({ status: 'rejected', reason })
        expect(fs.readFileSync(dbPath)).toEqual(before)
        await insertStudyNamed('Study after the rejection')
        expect(studyNames(dbPath)).toEqual([
            'Live study',
            'Study after the rejection',
        ])
    }

    test('refuses a file that is not a database', async () => {
        const file = createFile('text.sqlite', 'not a database '.repeat(1000))

        await expectRejected(file, 'corrupted')
    })

    test('refuses a file that cannot be opened', async () => {
        await expectRejected(path.join(workDir, 'missing.sqlite'), 'corrupted')
    })

    test('refuses a truncated backup', async () => {
        const content = fs.readFileSync(DB_V3_0_9)
        const file = createFile(
            'truncated.sqlite',
            content.subarray(0, content.length / 2)
        )

        await expectRejected(file, 'corrupted')
    })

    test('refuses a backup with a damaged page', async () => {
        const content = fs.readFileSync(DB_V3_0_9)
        const pageSize = content.readUInt16BE(16)
        content.fill(0xff, pageSize * 10, pageSize * 11)
        const file = createFile('damaged.sqlite', content)

        await expectRejected(file, 'corrupted')
    })

    test('refuses a backup from v3.0.4', async () => {
        await expectRejected(DB_V3_0_4, 'incompatible')
    })

    test('refuses a database of another application', async () => {
        const file = path.join(workDir, 'foreign.sqlite')
        const foreign = new DatabaseSync(file)
        foreign.exec('CREATE TABLE invoice (id INTEGER PRIMARY KEY)')
        foreign.close()

        await expectRejected(file, 'incompatible')
    })

    test('refuses an empty file', async () => {
        await expectRejected(createFile('empty.sqlite', ''), 'incompatible')
    })
})
