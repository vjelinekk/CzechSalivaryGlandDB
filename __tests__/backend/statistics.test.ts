import { setEncryptionKey } from '../../src/backend/utils/encryption'
import {
    getAllPatients,
    getChiSquareContingencyTable,
    getFilteredPatients,
    getKaplanMeierData,
    getTnmDistribution,
    getTTestData,
    savePatientWithStudies,
} from '../../src/backend/services/patientService'
import { insertStudy } from '../../src/backend/repositories/studyRepository'
import { InferenceChiSquareCategories } from '../../src/backend/enums'
import { PatientDto } from '../../src/ipc/dtos/PatientDto'
import { FilteredColumnsDto } from '../../src/ipc/dtos/FilteredColumnsDto'
import { ITTestGroupsDto } from '../../src/ipc/dtos/ITTestGroupsDto'
import { KaplanMeierDataDto } from '../../src/ipc/dtos/KaplanMeierDataDto'
import { FormTypeEnum } from '../../src/ipc/dtos/enums/FormTypeEnum'
import { KaplanMeierTypeEnum } from '../../src/ipc/dtos/enums/KaplanMeierTypeEnum'
import { TumorTypeEnum } from '../../src/ipc/dtos/enums/TumorTypeEnum'
import {
    STATISTICS_DATASET,
    STATISTICS_STUDIES,
    TNM8,
    TNM9,
} from '../fixtures/syntheticPatients'
import { closeTempDb, openTempDb } from './helpers/tempDb'

type Categories = Record<InferenceChiSquareCategories, string[]>

let dbPath: string
let studyIds: number[]

beforeAll(async () => {
    setEncryptionKey('')
    dbPath = await openTempDb()
    studyIds = []
    for (const study of STATISTICS_STUDIES) {
        studyIds.push(await insertStudy(study))
    }
    // Saved one by one, so the patients get ids 1–12 in dataset order.
    for (const { patient, studies } of STATISTICS_DATASET) {
        await savePatientWithStudies(
            patient,
            studies.map((index) => ({ id: studyIds[index] }))
        )
    }
})

afterAll(async () => {
    await closeTempDb(dbPath)
})

// The queries have no ORDER BY, so only the set of patients is compared.
const ids = (patients: PatientDto[]) =>
    patients.map((patient) => patient.id).sort((a, b) => a - b)

const filter = (
    overrides: Partial<FilteredColumnsDto> = {}
): FilteredColumnsDto => ({
    form_type: [],
    typ_nadoru: null,
    typ_terapie: [],
    histopatologie_vysledek: [],
    perzistence: null,
    recidiva: null,
    stav: null,
    pohlavi: null,
    ...overrides,
})

const categories = (overrides: Partial<Categories> = {}): Categories => ({
    histologicalTypes: [],
    tClassification: [],
    nClassification: [],
    mClassification: [],
    persistence: [],
    recurrence: [],
    state: [],
    ...overrides,
})

const sortKaplanMeier = (data: KaplanMeierDataDto) =>
    Object.fromEntries(
        Object.entries(data).map(([key, rows]) => [
            key,
            [...rows].sort((a, b) =>
                JSON.stringify(a).localeCompare(JSON.stringify(b))
            ),
        ])
    )

test('the dataset loads back as saved', async () => {
    const patients = await getAllPatients()

    expect(ids(patients)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
    expect([...patients].sort((a, b) => a.id - b.id)).toMatchSnapshot()
})

describe('filtering patients', () => {
    test.each<[string, Partial<FilteredColumnsDto>, number[]]>([
        ['no filter', {}, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]],
        [
            'malignant',
            { typ_nadoru: TumorTypeEnum.MALIGNANT },
            [1, 2, 3, 4, 5, 6, 7, 8, 12],
        ],
        ['benign', { typ_nadoru: TumorTypeEnum.BENIGN }, [9, 10, 11]],
        [
            'submandibular and sublingual',
            {
                form_type: [
                    FormTypeEnum.submandibularMalignant,
                    FormTypeEnum.sublingualMalignant,
                ],
            },
            [4, 5, 6, 11, 12],
        ],
        [
            'surgical or not indicated therapy',
            { typ_terapie: ['chirurgical', 'not-indicated'] },
            [1, 2, 4, 6, 7, 8, 9, 10, 11, 12],
        ],
        ['persistence', { perzistence: 'yes' }, [3, 5, 12]],
        ['no recurrence', { recidiva: 'no' }, [1, 3, 5, 6, 8, 9, 11]],
        ['deceased', { stav: 'deceased' }, [2, 5, 12]],
        ['male', { pohlavi: 'male' }, [2, 3, 5, 8, 10, 12]],
        [
            'histopathology',
            {
                histopatologie_vysledek: [
                    'adenoid-cystic-carcinoma',
                    'pleomorphic-adenoma',
                ],
            },
            [3, 4, 9, 11],
        ],
        [
            'malignant, male and alive',
            {
                typ_nadoru: TumorTypeEnum.MALIGNANT,
                pohlavi: 'male',
                stav: 'alive',
            },
            [3, 8],
        ],
    ])('by %s', async (_name, overrides, expected) => {
        expect(ids(await getFilteredPatients(filter(overrides)))).toEqual(
            expected
        )
    })

    test('within a study', async () => {
        expect(ids(await getFilteredPatients(filter(), studyIds[0]))).toEqual([
            1, 4, 8, 9,
        ])
        expect(
            ids(
                await getFilteredPatients(
                    filter({ typ_nadoru: TumorTypeEnum.MALIGNANT }),
                    studyIds[0]
                )
            )
        ).toEqual([1, 4, 8])
    })
})

describe('Kaplan-Meier data', () => {
    const histologies = filter({
        histopatologie_vysledek: [
            'mucoepidermoid-carcinoma',
            'adenoid-cystic-carcinoma',
            'acinic-cell-carcinoma',
            'pleomorphic-adenoma',
        ],
    })

    test.each([
        ['survival', KaplanMeierTypeEnum.survival],
        ['recurrence', KaplanMeierTypeEnum.recidive],
    ])('for %s', async (_name, type) => {
        const data = await getKaplanMeierData(type, histologies)

        expect(sortKaplanMeier(data)).toMatchSnapshot()
    })
})

describe('chi-square contingency table', () => {
    test('histology by state', async () => {
        const table = await getChiSquareContingencyTable(
            2,
            2,
            {
                0: categories({
                    histologicalTypes: ['mucoepidermoid-carcinoma'],
                }),
                1: categories({
                    histologicalTypes: [
                        'adenoid-cystic-carcinoma',
                        'acinic-cell-carcinoma',
                    ],
                }),
            },
            {
                0: categories({ state: ['alive'] }),
                1: categories({ state: ['deceased'] }),
            }
        )

        expect(table).toEqual([
            [2, 2],
            [2, 1],
        ])
    })

    test('clinical T by recurrence and persistence in TNM9', async () => {
        const table = await getChiSquareContingencyTable(
            3,
            2,
            {
                0: categories({ tClassification: ['T1'] }),
                1: categories({ tClassification: ['T2', 'T3'] }),
                2: categories({
                    tClassification: ['T4'],
                    nClassification: ['N2'],
                }),
            },
            {
                0: categories({ recurrence: ['yes'] }),
                1: categories({ recurrence: ['no'], persistence: ['no'] }),
            },
            TNM9.edition
        )

        expect(table).toEqual([
            [0, 2],
            [3, 0],
            [0, 0],
        ])
    })

    test('clinical T across all editions', async () => {
        const table = await getChiSquareContingencyTable(
            1,
            2,
            { 0: categories({ tClassification: ['T1'] }) },
            {
                0: categories({ mClassification: ['M0'] }),
                1: categories({ mClassification: ['M1'] }),
            }
        )

        expect(table).toEqual([[3, 0]])
    })

    test('counts zero for rows or columns without categories', async () => {
        const table = await getChiSquareContingencyTable(
            2,
            2,
            { 0: categories({ state: ['alive'] }) },
            { 0: categories(), 1: categories({ state: ['alive'] }) }
        )

        expect(table).toEqual([
            [5, 5],
            [0, 0],
        ])
    })
})

describe('t-test data', () => {
    const groups = (
        first: Partial<Categories>,
        second: Partial<Categories>
    ): ITTestGroupsDto => ({
        first: categories(first),
        second: categories(second),
    })

    test('groups malignant patients by histology', async () => {
        const data = await getTTestData(
            groups(
                { histologicalTypes: ['mucoepidermoid-carcinoma'] },
                {
                    histologicalTypes: [
                        'adenoid-cystic-carcinoma',
                        'acinic-cell-carcinoma',
                    ],
                }
            )
        )

        expect(ids(data.group1)).toEqual([1, 2, 6, 12])
        expect(ids(data.group2)).toEqual([3, 4, 5, 7])
        expect(
            data.group1
                .map((p) => [p.id, p.vek_pri_diagnoze])
                .sort(([a], [b]) => a - b)
        ).toEqual([
            [1, 45],
            [2, 70],
            [6, 39],
            [12, 68],
        ])
    })

    test('groups malignant patients by T classification in TNM9', async () => {
        const data = await getTTestData(
            groups(
                { tClassification: ['T1'] },
                { tClassification: ['T3', 'T4'], state: ['deceased'] }
            ),
            TNM9.edition
        )

        expect(ids(data.group1)).toEqual([1, 6])
        expect(ids(data.group2)).toEqual([2, 5, 12])
    })

    test('an empty group selects every malignant patient', async () => {
        const data = await getTTestData(groups({}, { state: ['alive'] }))

        expect(ids(data.group1)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 12])
        expect(ids(data.group2)).toEqual([1, 3, 4, 6, 8])
    })
})

describe('TNM distribution', () => {
    test('in TNM9', async () => {
        const distribution = await getTnmDistribution(
            [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
            TNM9.edition
        )

        expect(distribution).toEqual({
            clinical: {
                t: { T1: 2, T2: 2, T3: 2, T4: 1 },
                n: { N0: 3, N1: 2, N2: 2 },
                m: { M0: 6, M1: 1 },
                stage: {
                    'Stage I': 1,
                    'Stage II': 2,
                    'Stage IIIA': 1,
                    'Stage IIIB': 2,
                    'Stage IV': 1,
                },
            },
            pathological: {
                t: { T3: 2 },
                n: { N0: 1, N1: 1 },
                m: { M0: 2 },
                stage: { 'Stage IIIA': 1, 'Stage IIIB': 1 },
            },
        })
    })

    test('in TNM8 for a subset of patients', async () => {
        const distribution = await getTnmDistribution([1, 7], TNM8.edition)

        expect(distribution).toEqual({
            clinical: {
                t: { T1: 1 },
                n: { N0: 1 },
                m: { M0: 1 },
                stage: { 'Stage I': 1 },
            },
            pathological: { t: {}, n: {}, m: {}, stage: {} },
        })
    })

    test('is empty without patients', async () => {
        expect(await getTnmDistribution([], TNM9.edition)).toEqual({
            clinical: { t: {}, n: {}, m: {}, stage: {} },
            pathological: { t: {}, n: {}, m: {}, stage: {} },
        })
    })
})
