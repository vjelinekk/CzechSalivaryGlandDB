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
import { closeDb } from '../../src/backend/dbManager'
import { StudyTypeEnum } from '../../src/ipc/dtos/enums/StudyTypeEnum'
import { dumpContents } from './helpers/sqliteInspector'
import { closeTempDb, openTempDb } from './helpers/tempDb'

// The backup service finds the database through the application path.
jest.mock('electron', () => ({
    app: { getAppPath: jest.fn(), isPackaged: false },
    dialog: { showSaveDialog: jest.fn(), showOpenDialog: jest.fn() },
}))

let dbPath: string
let workDir: string

const openAppDb = async () => {
    dbPath = await openTempDb()
    jest.mocked(app.getAppPath).mockReturnValue(path.dirname(dbPath))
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
    await restoreBackup()
}

const insertStudyNamed = (name: string) =>
    insertStudy({ nazev_studie: name, typ_studie: StudyTypeEnum.special })

const studyNames = (file: string) =>
    dumpContents(file).study.map((study) => study.study_name)

describe('creating a backup', () => {
    beforeEach(openAppDb)
    afterEach(closeAppDb)

    test('copies the database file', async () => {
        await insertStudyNamed('Synthetic study')
        const backupPath = path.join(workDir, 'backup.sqlite')

        await backUpTo(backupPath)

        expect(fs.readFileSync(backupPath)).toEqual(fs.readFileSync(dbPath))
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
        await backUpTo(backupPath)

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

    // Known bug: the open connection keeps serving the replaced data and the
    // next write puts its stale pages into the restored file.
    test.failing(
        'reads the restored data and keeps it after the next write',
        async () => {
            await restoreFrom(backupPath)

            expect(
                (await getStudies()).map((study) => study.nazev_studie)
            ).toEqual(BACKUP_STUDIES)

            await insertStudyNamed('Study after restore')
            await closeDb()

            expect(studyNames(dbPath)).toEqual([
                ...BACKUP_STUDIES,
                'Study after restore',
            ])
        }
    )
})
