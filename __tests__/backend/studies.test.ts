import { FormType } from '../../src/backend/constants'
import { setEncryptionKey } from '../../src/backend/utils/encryption'
import {
    deletePatientFromAllStudies,
    deletePatientFromStudy,
    deleteStudy,
    getStudies,
    getStudiesByFormType,
    getStudiesByPatientId,
    insertPatientToStudy,
    insertStudy,
    saveStudy,
    updatePatientsStudies,
} from '../../src/backend/repositories/studyRepository'
import { getPatientsInStudy } from '../../src/backend/repositories/patientRepository'
import {
    deletePatientWithStudies,
    getPatient,
    savePatient,
} from '../../src/backend/services/patientService'
import { StudyDto } from '../../src/ipc/dtos/StudyDto'
import { StudyTypeEnum } from '../../src/ipc/dtos/enums/StudyTypeEnum'
import { fullPatient } from '../fixtures/syntheticPatients'
import { dumpContents } from './helpers/sqliteInspector'
import { closeTempDb, openTempDb } from './helpers/tempDb'

let dbPath: string

beforeAll(() => setEncryptionKey(''))

beforeEach(async () => {
    dbPath = await openTempDb()
})

afterEach(async () => {
    await closeTempDb(dbPath)
})

const sortById = <T extends { id?: number }>(items: T[]): T[] =>
    [...items].sort((a, b) => (a.id as number) - (b.id as number))

const studyIdsOf = async (patientId: number) =>
    sortById(await getStudiesByPatientId(patientId)).map((study) => study.id)

const patientIdsIn = async (studyId: number) =>
    sortById(await getPatientsInStudy(studyId)).map((patient) => patient.id)

const studyLinks = () =>
    dumpContents(dbPath).is_in_study.sort(
        (a, b) =>
            Number(a.id_study) - Number(b.id_study) ||
            Number(a.id_patient) - Number(b.id_patient)
    )

describe('saving studies', () => {
    test('inserts a new study and updates it by id', async () => {
        const id = await saveStudy({
            nazev_studie: 'Synthetic study',
            typ_studie: StudyTypeEnum.parotid,
        })

        const updatedId = await saveStudy({
            id,
            nazev_studie: 'Renamed study',
            typ_studie: StudyTypeEnum.special,
        })

        expect(typeof id).toBe('number')
        expect(updatedId).toBe(id)
        expect(await getStudies()).toEqual([
            {
                id,
                nazev_studie: 'Renamed study',
                typ_studie: StudyTypeEnum.special,
            },
        ])
    })

    test('lists the studies of a gland together with special studies', async () => {
        const studies: StudyDto[] = [
            { nazev_studie: 'Parotid', typ_studie: StudyTypeEnum.parotid },
            {
                nazev_studie: 'Submandibular',
                typ_studie: StudyTypeEnum.submandibular,
            },
            { nazev_studie: 'Special', typ_studie: StudyTypeEnum.special },
        ]
        const [parotid, , special] = await Promise.all(
            studies.map((study) => insertStudy(study))
        )

        const listed = await getStudiesByFormType(StudyTypeEnum.parotid)

        expect(sortById(listed)).toEqual(
            sortById([
                { id: parotid, ...studies[0] },
                { id: special, ...studies[2] },
            ])
        )
    })
})

describe('patients in studies', () => {
    let first: number
    let second: number
    let studyA: number
    let studyB: number

    beforeEach(async () => {
        first = await savePatient(fullPatient(FormType.parotidMalignant))
        second = await savePatient(fullPatient(FormType.submandibularBenign))
        studyA = await insertStudy({
            nazev_studie: 'Study A',
            typ_studie: StudyTypeEnum.special,
        })
        studyB = await insertStudy({
            nazev_studie: 'Study B',
            typ_studie: StudyTypeEnum.special,
        })
        await insertPatientToStudy({ id_study: studyA, id_patient: first })
        await insertPatientToStudy({ id_study: studyB, id_patient: first })
        await insertPatientToStudy({ id_study: studyA, id_patient: second })
    })

    test('links patients and studies many-to-many', async () => {
        expect(await studyIdsOf(first)).toEqual([studyA, studyB])
        expect(await studyIdsOf(second)).toEqual([studyA])
        expect(await patientIdsIn(studyA)).toEqual([first, second])
        expect(await patientIdsIn(studyB)).toEqual([first])
    })

    test('loads full patients of a study', async () => {
        const [loaded] = await getPatientsInStudy(studyB)

        expect(loaded).toEqual(await getPatient(first))
    })

    test('does not add a patient to the same study twice', async () => {
        const added = await insertPatientToStudy({
            id_study: studyA,
            id_patient: first,
        })

        expect(added).toBe(false)
        expect(studyLinks()).toEqual([
            { id_study: studyA, id_patient: first },
            { id_study: studyA, id_patient: second },
            { id_study: studyB, id_patient: first },
        ])
    })

    test('replaces all studies of a patient', async () => {
        const updated = await updatePatientsStudies(second, [{ id: studyB }])

        expect(updated).toBe(true)
        expect(await studyIdsOf(second)).toEqual([studyB])
        expect(await studyIdsOf(first)).toEqual([studyA, studyB])
    })

    test('replaces the studies of a patient with several studies', async () => {
        const updated = await updatePatientsStudies(second, [
            { id: studyA },
            { id: studyB },
        ])

        expect(updated).toBe(true)
        expect(await studyIdsOf(second)).toEqual([studyA, studyB])
    })

    test('replacing with no studies removes the patient from all studies', async () => {
        const updated = await updatePatientsStudies(first, [])

        expect(updated).toBe(true)
        expect(studyLinks()).toEqual([{ id_study: studyA, id_patient: second }])
    })

    test('removes a patient from one study', async () => {
        const removed = await deletePatientFromStudy(studyA, first)

        expect(removed).toBe(true)
        expect(studyLinks()).toEqual([
            { id_study: studyA, id_patient: second },
            { id_study: studyB, id_patient: first },
        ])
    })

    test('removes a patient from all studies', async () => {
        const removed = await deletePatientFromAllStudies(first)

        expect(removed).toBe(true)
        expect(studyLinks()).toEqual([{ id_study: studyA, id_patient: second }])
        expect(await getPatient(first)).not.toBeNull()
    })

    test('deleting a study unlinks its patients and keeps them', async () => {
        const deleted = await deleteStudy({ id: studyA })

        expect(deleted).toBe(true)
        expect(await getStudies()).toEqual([
            {
                id: studyB,
                nazev_studie: 'Study B',
                typ_studie: StudyTypeEnum.special,
            },
        ])
        expect(studyLinks()).toEqual([{ id_study: studyB, id_patient: first }])
        expect(await getPatient(second)).not.toBeNull()
        expect(await patientIdsIn(studyA)).toEqual([])
    })

    test('deleting a patient keeps the study and its other patients', async () => {
        await deletePatientWithStudies({ id: first })

        expect(await patientIdsIn(studyA)).toEqual([second])
        expect(await patientIdsIn(studyB)).toEqual([])
        expect(await getStudies()).toHaveLength(2)
    })
})
