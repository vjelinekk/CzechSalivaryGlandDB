import fs from 'fs'
import os from 'os'
import path from 'path'
import { dialog } from 'electron'
import { FormType } from '../../src/backend/constants'
import { setEncryptionKey } from '../../src/backend/utils/encryption'
import {
    getAllPatients,
    getPatient,
    savePatient,
    savePatientWithStudies,
} from '../../src/backend/services/patientService'
import { exportPatients } from '../../src/backend/services/exportService'
import { importPatientsFromFile } from '../../src/backend/services/importService'
import { insertStudy } from '../../src/backend/repositories/studyRepository'
import {
    saveMLModel,
    saveMLPrediction,
} from '../../src/backend/repositories/mlRepository'
import { PatientDto } from '../../src/ipc/dtos/PatientDto'
import { StudyTypeEnum } from '../../src/ipc/dtos/enums/StudyTypeEnum'
import { PatientType } from '../../src/frontend/types'
import { LEGACY_EXPORT_V2 } from '../fixtures/legacyExport'
import { formPatient, TNM8, TNM9 } from '../fixtures/syntheticPatients'
import { omit } from './helpers/objects'
import { dumpContents, dumpPatientRows } from './helpers/sqliteInspector'
import { closeTempDb, openTempDb } from './helpers/tempDb'
import { editSheet, readSheet, setCell } from './helpers/xlsx'

jest.mock('electron', () => ({
    dialog: { showSaveDialog: jest.fn() },
}))

const TEST_KEY =
    'ffeeddccbbaa99887766554433221100ffeeddccbbaa99887766554433221100'
const OTHER_KEY =
    '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
const ENCRYPTED_VALUE = /^[0-9a-f]+:[0-9a-f]{32}$/

let dbPath: string
let workDir: string

beforeEach(async () => {
    // The import logs every legacy-format patient.
    jest.spyOn(console, 'log').mockImplementation(() => undefined)
    setEncryptionKey('')
    workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'csgdb-xlsx-'))
    dbPath = await openTempDb()
})

afterEach(async () => {
    jest.restoreAllMocks()
    setEncryptionKey('')
    await closeTempDb(dbPath)
    fs.rmSync(workDir, { recursive: true, force: true })
})

const exportFiles = async (
    patients: PatientDto[],
    { anonymized = false, language = 'cs' } = {}
): Promise<string[]> => {
    const dir = fs.mkdtempSync(path.join(workDir, 'export-'))
    jest.mocked(dialog.showSaveDialog).mockResolvedValue({
        canceled: false,
        filePath: path.join(dir, 'patients.xlsx'),
    })
    await exportPatients(
        patients.map((patient) => ({ ...patient }) as PatientType),
        anonymized,
        language
    )
    return fs
        .readdirSync(dir)
        .sort()
        .map((file) => path.join(dir, file))
}

const exportFile = async (
    patients: PatientDto[],
    options?: { anonymized?: boolean; language?: string }
): Promise<string> => {
    const [file] = await exportFiles(patients, options)
    return file
}

// Another installation of the application: a new, empty database.
const switchToEmptyDb = async () => {
    await closeTempDb(dbPath)
    dbPath = await openTempDb()
}

const saveAndLoad = async (patient: PatientDto) =>
    getPatient(await savePatient(patient))

// Attachments are inserted concurrently, so their order is not guaranteed.
const comparable = (patient: PatientDto) => ({
    ...omit(patient, 'id'),
    attachments: patient.attachments?.split(',').sort().join(','),
})

const silenceErrors = () =>
    jest.spyOn(console, 'error').mockImplementation(() => undefined)

const FORM_TYPES: [string, FormType][] = [
    ['parotid malignant', FormType.parotidMalignant],
    ['submandibular malignant', FormType.submandibularMalignant],
    ['sublingual malignant', FormType.sublingualMalignant],
    ['parotid benign', FormType.parotidBenign],
    ['submandibular benign', FormType.submandibularBenign],
]

// Benign histology keys translate back to `core-result-*` keys of the same
// text, which the import does not know, so it drops the whole
// histopathology and the open biopsy result; getPatient leaves them out.
const BENIGN_HISTOLOGY_LOST: PatientDto = {
    otevrena_vysledek: undefined,
    histopatologie_vysledek: undefined,
    velikost_nadoru_histopatologie: undefined,
    velikost_nadoru_neurcena_histopatologie: undefined,
    okraj_resekce_histopatologie: undefined,
    lymfovaskularni_invaze_histopatologie: undefined,
    perineuralni_invaze_histopatologie: undefined,
    pocet_lymfatickych_uzlin_s_metastazou_histopatologie: undefined,
    extranodalni_sireni_histopatologie: undefined,
    extranodalni_sireni_vysledek_histopatologie: undefined,
    prokazane_vzdalene_metastazy_histopatologie: undefined,
    misto_vyskytu_vzdalene_metastazy_histopatologie: undefined,
}

// Fields that differ after the transfer: the export translates values and
// the import maps each text back to the first key that has it.
const transferChanges = (formType: FormType, language: string): PatientDto => {
    switch (formType) {
        case FormType.parotidMalignant:
            return {
                funkce_n_vii_dle_h_b_pooperacne: 'iii',
                typ_nd: 'elective-cN0',
            }
        case FormType.submandibularMalignant:
            return { typ_nd: 'elective-cN0' }
        case FormType.sublingualMalignant:
            return {}
        default:
            // "Warthin's tumor" is the only English text of its key.
            return language === 'en'
                ? BENIGN_HISTOLOGY_LOST
                : { ...BENIGN_HISTOLOGY_LOST, core_vysledek: undefined }
    }
}

describe('XLSX transfer', () => {
    test.each(
        FORM_TYPES.flatMap(([name, formType]) =>
            ['cs', 'en'].map((language) => [name, language, formType] as const)
        )
    )(
        'transfers a %s patient exported in "%s" to another database',
        async (_name, language, formType) => {
            const original = await saveAndLoad(formPatient(formType))
            const file = await exportFile([original], { language })
            await switchToEmptyDb()

            await expect(importPatientsFromFile(file)).resolves.toBeUndefined()

            expect(comparable(await getPatient(1))).toEqual(
                comparable({
                    ...original,
                    ...transferChanges(formType, language),
                })
            )
        }
    )

    test('writes one file per gland and type, named after them', async () => {
        const patients = []
        for (const [, formType] of FORM_TYPES) {
            patients.push(await saveAndLoad(formPatient(formType)))
        }

        const files = await exportFiles(patients)

        expect(files.map((file) => path.basename(file))).toEqual([
            'patients_podcelistni.xlsx',
            'patients_podcelistni_benigni.xlsx',
            'patients_podjazykova.xlsx',
            'patients_priusni.xlsx',
            'patients_priusni_benigni.xlsx',
        ])
    })

    test('transfers attachment paths but not studies and ML predictions', async () => {
        const studyId = await insertStudy({
            nazev_studie: 'Synthetic study',
            typ_studie: StudyTypeEnum.special,
        })
        const id = await savePatientWithStudies(
            formPatient(FormType.parotidMalignant),
            [{ id: studyId }]
        )
        const modelId = await saveMLModel({
            model_path: 'C:\\synthetic\\overall_survival_rsf.pkl',
            model_type: 'overall_survival',
            algorithm: 'rsf',
            c_index: 0.71,
            bootstrap_c_index: 0.69,
            bootstrap_c_index_std: 0.02,
            n_samples: 120,
            n_events: 45,
            training_date: '2026-01-15T10:00:00.000Z',
            feature_names: '["age","gender"]',
        })
        await saveMLPrediction({
            id_patient: id,
            id_model: modelId,
            model_type: 'overall_survival',
            algorithm: 'rsf',
            risk_score: 0.42,
            result_json: '{"risk_score":0.42}',
            calculation_date: '2026-02-01T08:00:00.000Z',
        })
        const file = await exportFile([await getPatient(id)])
        await switchToEmptyDb()

        await importPatientsFromFile(file)

        const contents = dumpContents(dbPath)
        expect(contents.study).toEqual([])
        expect(contents.is_in_study).toEqual([])
        expect(contents.ml_model).toEqual([])
        expect(contents.ml_prediction).toEqual([])
        expect(
            contents.attachment.map((attachment) => attachment.file_path).sort()
        ).toEqual(['C:\\synthetic\\a.pdf', 'C:\\synthetic\\b.png'])
    })

    test('transfers further TNM editions through other_stagings_json as raw value ids', async () => {
        const id = await savePatient(formPatient(FormType.parotidMalignant))
        await savePatient({
            ...formPatient(FormType.parotidMalignant),
            id,
            id_edition: TNM8.edition,
            t_klasifikace_klinicka_id: TNM8.T1,
            n_klasifikace_klinicka_id: TNM8.N0,
            m_klasifikace_klinicka_id: TNM8.M0,
            tnm_klasifikace_klinicka_id: TNM8.stageI,
            t_klasifikace_patologicka_id: null,
            n_klasifikace_patologicka_id: null,
            m_klasifikace_patologicka_id: null,
            tnm_klasifikace_patologicka_id: null,
        })
        const stagings = dumpPatientRows(dbPath, id).patient_staging
        expect(stagings).toHaveLength(2)
        const file = await exportFile([await getPatient(id)])

        expect((await readSheet(file))[0]).toEqual(
            expect.objectContaining({
                id_edition: TNM8.edition,
                edition: 'TNM8',
                t_klasifikace_klinicka_id: TNM8.T1,
                t_klasifikace_klinicka: 'T1',
                t_klasifikace_patologicka_id: null,
                id_edition_2: TNM9.edition,
                edition_2: 'TNM9',
                t_klasifikace_klinicka_id_2: TNM9.T3,
                t_klasifikace_klinicka_2: 'T3',
                tnm_klasifikace_patologicka_id_2: TNM9.stageIV,
                tnm_klasifikace_patologicka_2: 'Stage IV',
            })
        )

        await switchToEmptyDb()
        await importPatientsFromFile(file)

        expect(dumpPatientRows(dbPath, 1).patient_staging).toEqual(stagings)
    })

    test('creates duplicate patients when the same file is imported twice', async () => {
        const file = await exportFile([
            await saveAndLoad(formPatient(FormType.submandibularMalignant)),
        ])
        await switchToEmptyDb()

        await importPatientsFromFile(file)
        await importPatientsFromFile(file)

        const [first, second] = await getAllPatients()
        expect([first.id, second.id]).toEqual([1, 2])
        expect(comparable(second)).toEqual(comparable(first))
    })

    const exportNamed = async (names: string[]) => {
        const patients = []
        for (const name of names) {
            patients.push(
                await saveAndLoad(
                    formPatient(FormType.parotidMalignant, { jmeno: name })
                )
            )
        }
        return exportFile(patients)
    }

    const importedNames = async () =>
        (await getAllPatients()).map(({ id, jmeno }) => ({ id, jmeno }))

    test('silently skips a row that savePatient cannot save and saves the others', async () => {
        const file = await exportNamed(['First', 'Second', 'Third'])
        // A birth number typed as a number cannot be encrypted.
        await editSheet(file, (worksheet) =>
            setCell(worksheet, 3, 'rodne_cislo', 1234567890)
        )
        await switchToEmptyDb()
        setEncryptionKey(TEST_KEY)
        silenceErrors()

        await expect(importPatientsFromFile(file)).resolves.toBeUndefined()

        expect(await importedNames()).toEqual([
            { id: 1, jmeno: 'First' },
            { id: 2, jmeno: 'Third' },
        ])
    })

    test('stops at a row the database rejects and keeps the rows before it', async () => {
        const file = await exportNamed(['First', 'Second', 'Third'])
        await editSheet(file, (worksheet) =>
            setCell(worksheet, 3, 't_klasifikace_klinicka_id', 99999)
        )
        await switchToEmptyDb()

        await expect(importPatientsFromFile(file)).rejects.toThrow(
            /FOREIGN KEY constraint failed/
        )

        expect(await importedNames()).toEqual([{ id: 1, jmeno: 'First' }])
    })

    test('imports an empty row in the middle as an empty parotid malignant patient', async () => {
        const file = await exportNamed(['First', 'Second'])
        await editSheet(file, (worksheet) => worksheet.spliceRows(3, 0, []))
        await switchToEmptyDb()

        await importPatientsFromFile(file)

        expect(await importedNames()).toEqual([
            { id: 1, jmeno: 'First' },
            { id: 2, jmeno: null },
            { id: 3, jmeno: 'Second' },
        ])
        const { id, form_type, ...fields } = await getPatient(2)
        expect([id, form_type]).toEqual([2, FormType.parotidMalignant])
        expect(new Set(Object.values(fields))).toEqual(new Set([null, '']))
    })

    test('replaces name, surname and birth number in an anonymized export', async () => {
        const original = await saveAndLoad(
            formPatient(FormType.parotidMalignant)
        )
        const file = await exportFile([original], { anonymized: true })
        await switchToEmptyDb()

        await importPatientsFromFile(file)

        expect(comparable(await getPatient(1))).toEqual(
            comparable({
                ...original,
                ...transferChanges(FormType.parotidMalignant, 'cs'),
                jmeno: 'anonymizováno',
                prijmeni: 'anonymizováno',
                rodne_cislo: 'anonymizováno',
            })
        )
    })

    test('exports the stale malignant values of a patient changed to benign', async () => {
        const id = await savePatient(formPatient(FormType.parotidMalignant))
        await savePatient({ ...formPatient(FormType.parotidBenign), id })

        const [row] = await readSheet(await exportFile([await getPatient(id)]))

        expect(row).toEqual(
            expect.objectContaining({
                form_type: FormType.parotidBenign,
                // The benign value saved last is "II".
                funkce_n_vii_dle_h_b_pooperacne: 'III',
                typ_nd: 'Elektivní (cN0)',
                id_edition: TNM9.edition,
                t_klasifikace_klinicka_id: TNM9.T3,
            })
        )
    })
})

describe('XLSX transfer with encryption', () => {
    test('exports plaintext and encrypts it again with the key of the target database', async () => {
        setEncryptionKey(TEST_KEY)
        const original = await saveAndLoad(
            formPatient(FormType.parotidMalignant)
        )
        const file = await exportFile([original])
        await switchToEmptyDb()
        setEncryptionKey(OTHER_KEY)

        await importPatientsFromFile(file)

        expect((await readSheet(file))[0]).toEqual(
            expect.objectContaining({
                jmeno: 'Synthetic',
                prijmeni: `Patient ${FormType.parotidMalignant}`,
                rodne_cislo: '0000000000',
            })
        )
        expect(comparable(await getPatient(1))).toEqual(
            comparable({
                ...original,
                ...transferChanges(FormType.parotidMalignant, 'cs'),
            })
        )
        expect(dumpPatientRows(dbPath, 1).patient).toEqual([
            expect.objectContaining({
                name: expect.stringMatching(ENCRYPTED_VALUE),
                surname: expect.stringMatching(ENCRYPTED_VALUE),
                personal_identification_number:
                    expect.stringMatching(ENCRYPTED_VALUE),
            }),
        ])
    })

    test('exports the ciphertext without its IV when the key is not entered', async () => {
        setEncryptionKey(TEST_KEY)
        const id = await savePatient(formPatient(FormType.parotidMalignant))
        const [stored] = dumpPatientRows(dbPath, id).patient
        const ciphertext = (column: unknown) => String(column).split(':')[0]
        // The login form sets an empty key when the key field is left empty.
        setEncryptionKey('')

        const file = await exportFile([await getPatient(id)])

        expect((await readSheet(file))[0]).toEqual(
            expect.objectContaining({
                jmeno: ciphertext(stored.name),
                prijmeni: ciphertext(stored.surname),
                rodne_cislo: ciphertext(stored.personal_identification_number),
            })
        )
    })
})

describe('XLSX import of the legacy format', () => {
    test('converts an export of v2 without id_edition', async () => {
        silenceErrors()

        await importPatientsFromFile(LEGACY_EXPORT_V2)

        const [first, second] = await getAllPatients()
        expect(first).toEqual(
            expect.objectContaining({
                id: 1,
                form_type: FormType.parotidMalignant,
                jmeno: 'Synthetic',
                prijmeni: 'Legacy One',
                pohlavi: 'female',
                koureni: 'yes',
                stav: 'alive',
                typ_terapie: 'surgical',
                core_vysledek: 'mucoepidermoid-carcinoma',
                // Biopsy subtypes are saved from the histopathology subtype.
                mukoepidermoidni_karcinom_core: 'high-grade',
                histopatologie_vysledek: 'mucoepidermoid-carcinoma',
                mukoepidermoidni_karcinom_histopatologie: 'high-grade',
                id_edition: TNM8.edition,
                t_klasifikace_klinicka_id: TNM8.T2,
                n_klasifikace_klinicka_id: TNM8.N0,
                m_klasifikace_klinicka_id: TNM8.M0,
                tnm_klasifikace_klinicka_id: TNM8.stageII,
                n_klasifikace_patologicka_id: TNM8.N1,
                tnm_klasifikace_patologicka_id: TNM8.stageIII,
            })
        )
        expect(second).toEqual(
            expect.objectContaining({
                id: 2,
                prijmeni: 'Legacy Two',
                stav: 'deceased',
                histopatologie_vysledek: 'adenoid-cystic-carcinoma',
                adenoidne_cysticky_karcinom_histopatologie:
                    'more-than-30-solid-component',
                t_klasifikace_klinicka_id: TNM8.T4a,
                n_klasifikace_klinicka_id: TNM8.N2b,
                m_klasifikace_klinicka_id: TNM8.M1,
                tnm_klasifikace_klinicka_id: TNM8.stageIVC,
            })
        )
        expect([first, second]).toMatchSnapshot()
    })
})
