import { FormType } from '../../src/backend/constants'
import { setEncryptionKey } from '../../src/backend/utils/encryption'
import {
    calculateStage,
    deletePatientStaging,
    getActiveEdition,
    getAllPatientStagings,
    getAllTnmEditions,
    getPatientStaging,
    getPatientStagingByEdition,
    savePatientStaging,
} from '../../src/backend/repositories/tnmRepository'
import { savePatient } from '../../src/backend/services/patientService'
import { PatientStagingEntity } from '../../src/backend/db-entities/PatientStagingEntity'
import { TNM8, TNM9 } from '../fixtures/syntheticPatients'
import { closeTempDb, openTempDb } from './helpers/tempDb'

let dbPath: string

beforeAll(() => setEncryptionKey(''))

beforeEach(async () => {
    dbPath = await openTempDb()
})

afterEach(async () => {
    await closeTempDb(dbPath)
})

describe('TNM editions', () => {
    test('TNM9 is the active edition', async () => {
        const tnm9 = {
            id: TNM9.edition,
            name: 'TNM9',
            active_from: '2025-01-01',
            is_active: 1,
        }
        const tnm8 = {
            id: TNM8.edition,
            name: 'TNM8',
            active_from: '2018-01-01',
            is_active: 0,
        }

        expect(await getActiveEdition()).toEqual(tnm9)
        expect(await getAllTnmEditions()).toEqual([tnm9, tnm8])
    })
})

describe('calculateStage', () => {
    const tnm9Stage = (id: number, code: string, sortOrder: number) => ({
        id,
        edition_id: TNM9.edition,
        category: 'G',
        code,
        description: code,
        sort_order: sortOrder,
    })

    test.each([
        [
            'T1 N0 M0',
            TNM9.T1,
            TNM9.N0,
            TNM9.M0,
            tnm9Stage(TNM9.stageI, 'Stage I', 1),
        ],
        [
            'T2 N0 M0',
            TNM9.T2,
            TNM9.N0,
            TNM9.M0,
            tnm9Stage(TNM9.stageII, 'Stage II', 2),
        ],
        [
            'T4 N0 M0',
            TNM9.T4,
            TNM9.N0,
            TNM9.M0,
            tnm9Stage(TNM9.stageIIIA, 'Stage IIIA', 3),
        ],
        [
            'T1 N1 M0',
            TNM9.T1,
            TNM9.N1,
            TNM9.M0,
            tnm9Stage(TNM9.stageIIIA, 'Stage IIIA', 3),
        ],
        [
            'T3 N1 M0',
            TNM9.T3,
            TNM9.N1,
            TNM9.M0,
            tnm9Stage(TNM9.stageIIIB, 'Stage IIIB', 4),
        ],
        [
            'T4 N2 M1',
            TNM9.T4,
            TNM9.N2,
            TNM9.M1,
            tnm9Stage(TNM9.stageIV, 'Stage IV', 5),
        ],
        [
            'M1 alone',
            null,
            null,
            TNM9.M1,
            tnm9Stage(TNM9.stageIV, 'Stage IV', 5),
        ],
    ])('stages TNM9 %s', async (_name, t, n, m, expected) => {
        expect(await calculateStage(TNM9.edition, t, n, m)).toEqual(expected)
    })

    test.each([
        [
            'T1 N0 M0',
            TNM8.T1,
            TNM8.N0,
            TNM8.M0,
            {
                id: TNM8.stageI,
                code: 'Stage I',
                description: 'T1 N0 M0',
                sort_order: 1,
            },
        ],
        [
            'T2 N1 M0',
            TNM8.T2,
            TNM8.N1,
            TNM8.M0,
            {
                id: TNM8.stageIII,
                code: 'Stage III',
                description: 'T3 N0 M0 or T1-3 N1 M0',
                sort_order: 3,
            },
        ],
        [
            'T4b N1 M0',
            TNM8.T4b,
            TNM8.N1,
            TNM8.M0,
            {
                id: TNM8.stageIVB,
                code: 'Stage IVB',
                description: 'T4b any N M0 or any T N3 M0',
                sort_order: 5,
            },
        ],
        [
            'T4b N1 M1',
            TNM8.T4b,
            TNM8.N1,
            TNM8.M1,
            {
                id: TNM8.stageIVC,
                code: 'Stage IVC',
                description: 'Any T any N M1',
                sort_order: 6,
            },
        ],
    ])('stages TNM8 %s', async (_name, t, n, m, expected) => {
        expect(await calculateStage(TNM8.edition, t, n, m)).toEqual({
            ...expected,
            edition_id: TNM8.edition,
            category: 'G',
        })
    })

    test.each([
        ['an incomplete TNM', TNM9.edition, TNM9.T1, null, TNM9.M0],
        ['no values', TNM9.edition, null, null, null],
        ['values of another edition', TNM9.edition, TNM8.T1, TNM8.N0, TNM8.M0],
        ['an unknown edition', 99, TNM9.T1, TNM9.N0, TNM9.M0],
    ])('finds no stage for %s', async (_name, edition, t, n, m) => {
        expect(await calculateStage(edition, t, n, m)).toBeNull()
    })
})

describe('patient staging', () => {
    let patientId: number

    const staging = (
        editionId: number,
        values: Partial<PatientStagingEntity> = {}
    ): PatientStagingEntity => ({
        id_patient: patientId,
        id_edition: editionId,
        clinical_t_id: null,
        clinical_n_id: null,
        clinical_m_id: null,
        clinical_grade_id: null,
        pathological_t_id: null,
        pathological_n_id: null,
        pathological_m_id: null,
        pathological_grade_id: null,
        ...values,
    })

    const clinicalTnm9 = () =>
        staging(TNM9.edition, {
            clinical_t_id: TNM9.T1,
            clinical_n_id: TNM9.N0,
            clinical_m_id: TNM9.M0,
            clinical_grade_id: TNM9.stageI,
        })

    beforeEach(async () => {
        // A second patient, so that patient ids differ from staging ids.
        await savePatient({ form_type: FormType.parotidBenign })
        patientId = await savePatient({ form_type: FormType.parotidMalignant })
    })

    test('a patient saved without TNM has no staging', async () => {
        expect(await getAllPatientStagings(patientId)).toEqual([])
        expect(await getPatientStaging(patientId)).toBeNull()
    })

    test('inserts the staging of an edition', async () => {
        const input = clinicalTnm9()

        const id = await savePatientStaging(input)

        expect(typeof id).toBe('number')
        expect(await getAllPatientStagings(patientId)).toEqual([
            { id, ...input },
        ])
        expect(
            await getPatientStagingByEdition(patientId, TNM9.edition)
        ).toEqual({ id, ...input })
    })

    test('updates the staging of the same edition in place', async () => {
        const id = await savePatientStaging(clinicalTnm9())
        const changed = staging(TNM9.edition, {
            pathological_t_id: TNM9.T4,
            pathological_n_id: TNM9.N2,
            pathological_m_id: TNM9.M1,
            pathological_grade_id: TNM9.stageIV,
        })

        const result = await savePatientStaging(changed)

        expect(result).toBe(patientId)
        expect(await getAllPatientStagings(patientId)).toEqual([
            { id, ...changed },
        ])
    })

    test('clears the values missing from an update', async () => {
        const id = await savePatientStaging(clinicalTnm9())

        await savePatientStaging({
            id_patient: patientId,
            id_edition: TNM9.edition,
            clinical_t_id: TNM9.T2,
        } as PatientStagingEntity)

        expect(await getAllPatientStagings(patientId)).toEqual([
            { id, ...staging(TNM9.edition, { clinical_t_id: TNM9.T2 }) },
        ])
    })

    test('keeps one staging per edition', async () => {
        const tnm9Id = await savePatientStaging(clinicalTnm9())
        const tnm8 = staging(TNM8.edition, {
            clinical_t_id: TNM8.T2,
            clinical_n_id: TNM8.N0,
            clinical_m_id: TNM8.M0,
        })
        const tnm8Id = await savePatientStaging(tnm8)

        expect(
            await getPatientStagingByEdition(patientId, TNM8.edition)
        ).toEqual({ id: tnm8Id, ...tnm8 })
        expect(
            await getPatientStagingByEdition(patientId, TNM9.edition)
        ).toEqual({ id: tnm9Id, ...clinicalTnm9() })
        expect(await getAllPatientStagings(patientId)).toHaveLength(2)
    })

    test('deletes the stagings of every edition', async () => {
        await savePatientStaging(clinicalTnm9())
        await savePatientStaging(staging(TNM8.edition))

        const deleted = await deletePatientStaging(patientId)

        expect(deleted).toBe(true)
        expect(await getAllPatientStagings(patientId)).toEqual([])
    })
})
