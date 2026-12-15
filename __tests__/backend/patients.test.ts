import { DatabaseSync } from 'node:sqlite'
import { FormType } from '../../src/backend/constants'
import { setEncryptionKey } from '../../src/backend/utils/encryption'
import {
    deletePatientWithStudies,
    getAllPatients,
    getPatient,
    savePatient,
    savePatientWithStudies,
} from '../../src/backend/services/patientService'
import { insertStudy } from '../../src/backend/repositories/studyRepository'
import { PatientDto } from '../../src/ipc/dtos/PatientDto'
import { StudyTypeEnum } from '../../src/ipc/dtos/enums/StudyTypeEnum'
import { fullPatient, TNM8 } from '../fixtures/syntheticPatients'
import { omit } from './helpers/objects'
import { dumpContents, dumpPatientRows } from './helpers/sqliteInspector'
import { closeTempDb, openTempDb } from './helpers/tempDb'

let dbPath: string

beforeAll(() => setEncryptionKey(''))

beforeEach(async () => {
    dbPath = await openTempDb()
})

afterEach(async () => {
    await closeTempDb(dbPath)
})

// Attachments are inserted concurrently, so their order is not guaranteed.
const sortAttachments = (patient: PatientDto): PatientDto => ({
    ...patient,
    attachments: patient.attachments?.split(',').sort().join(','),
})

const loadSorted = async (id: number) => {
    const loaded = await getPatient(id)
    return loaded && sortAttachments(loaded)
}

const FORM_TYPES: [string, FormType][] = [
    ['parotid malignant', FormType.parotidMalignant],
    ['submandibular malignant', FormType.submandibularMalignant],
    ['sublingual malignant', FormType.sublingualMalignant],
    ['parotid benign', FormType.parotidBenign],
    ['submandibular benign', FormType.submandibularBenign],
]

describe('saving and loading a patient', () => {
    test.each(FORM_TYPES)(
        'round-trips a %s patient',
        async (_name, formType) => {
            const input = fullPatient(formType)

            const id = await savePatient(input)
            const loaded = await loadSorted(id)

            expect(typeof id).toBe('number')
            expect(loaded).toEqual(
                expect.objectContaining(sortAttachments({ ...input, id }))
            )
            expect(loaded).toMatchSnapshot()
        }
    )

    test.each(FORM_TYPES)(
        'updates a %s patient in place',
        async (_name, formType) => {
            const id = await savePatient(fullPatient(formType))
            const changed = omit(
                fullPatient(formType, {
                    id,
                    jmeno: 'Changed',
                    vek_pri_diagnoze: 62,
                    ...(formType !== FormType.sublingualMalignant && {
                        funkce_n_vii_dle_h_b_pooperacne: 'IV',
                    }),
                    histopatologie_vysledek: 'acinic-cell-carcinoma',
                    attachments: 'C:\\synthetic\\c.pdf',
                }),
                'mukoepidermoidni_karcinom_histopatologie'
            )

            const savedId = await savePatient(changed)

            expect(savedId).toBe(id)
            expect(await loadSorted(id)).toEqual(
                expect.objectContaining(changed)
            )
        }
    )

    test('changes nothing when an update fails', async () => {
        const id = await savePatient(fullPatient(FormType.parotidMalignant))
        const before = dumpContents(dbPath)

        await expect(
            savePatient(
                fullPatient(FormType.parotidMalignant, {
                    id,
                    jmeno: 'Changed',
                    t_klasifikace_klinicka_id: 99999,
                })
            )
        ).rejects.toThrow('FOREIGN KEY constraint failed')

        expect(dumpContents(dbPath)).toEqual(before)
    })

    test('loads empty values as null', async () => {
        const id = await savePatient({
            form_type: FormType.parotidMalignant,
            pohlavi: 'male',
        })

        const loaded = await loadSorted(id)

        expect(loaded).toEqual({
            id: 1,
            form_type: FormType.parotidMalignant,
            pohlavi: 'male',
            jmeno: null,
            prijmeni: null,
            id_pacient: null,
            rodne_cislo: null,
            vek_pri_diagnoze: null,
            kraj: null,
            jine_nadorove_onemocneni_v_oa: null,
            specifikace_mista_vyskytu_jineho_karcinomu: null,
            jine_onemocneni_velkych_slinnych_zlaz_v_oa: null,
            specifikace_onemocneni: null,
            koureni: null,
            pocet_cigaret_denne: null,
            jak_dlouho_kouri: null,
            pocet_balickoroku: null,
            abusus_alkoholu: null,
            rok_diagnozy: null,
            strana_nalezu: null,
            diagnosticke_metody: null,
            fnab: null,
            vysledek_fnab: null,
            core_biopsie: null,
            otevrena_biopsie: null,
            datum_zahajeni_lecby: null,
            typ_terapie: null,
            rozsah_chirurgicke_lecby: null,
            datum_prvni_kontroly_po_lecbe: null,
            perzistence: null,
            datum_prokazani_perzistence: null,
            recidiva: null,
            datum_prokazani_recidivy: null,
            stav: null,
            datum_umrti: null,
            posledni_kontrola: null,
            planovana_kontrola: null,
            poznamky: null,
            attachments: '',
            blokova_krcni_disekce: null,
            strana_blokove_krcni_disekce: null,
            typ_nd: null,
            rozsah_nd: null,
            adjuvantni_terapie: null,
            typ_nechirurgicke_terapie: null,
            funkce_n_vii_dle_h_b_predoperacne: null,
            funkce_n_vii_dle_h_b_pooperacne: null,
            pooperacni_komplikace: null,
            jine_pooperacni_komplikace: null,
        })
    })

    test('stores yes/no values as 1/0 and loads them back', async () => {
        const id = await savePatient({
            form_type: FormType.parotidMalignant,
            koureni: 'yes',
            abusus_alkoholu: 'no',
            stav: 'alive',
        })

        const loaded = await loadSorted(id)

        expect(loaded).toEqual(
            expect.objectContaining({
                koureni: 'yes',
                abusus_alkoholu: 'no',
                stav: 'alive',
            })
        )
        expect(dumpPatientRows(dbPath, id).patient).toEqual([
            expect.objectContaining({
                smokes: 1,
                alcohol_abuse: 0,
                is_alive: 1,
            }),
        ])
    })

    // An XLSX cell can hold a number or formatted text where text is expected.
    test.each([
        ['a whole number', 1, '1'],
        ['a decimal number', 1.5, '1.5'],
        ['formatted text', { richText: [] }, '[object Object]'],
    ])('stores %s in a text column as text', async (_name, value, expected) => {
        const id = await savePatient(
            fullPatient(FormType.parotidMalignant, {
                okraj_resekce_histopatologie: value,
            } as object)
        )

        expect((await getPatient(id)).okraj_resekce_histopatologie).toBe(
            expected
        )
    })

    test('a patient that fails to load does not hide the others', async () => {
        const first = await savePatient(fullPatient(FormType.parotidMalignant))
        const broken = await savePatient(fullPatient(FormType.parotidBenign))
        const last = await savePatient(fullPatient(FormType.parotidMalignant))
        // Saved names always contain ":", decrypting this one fails.
        const db = new DatabaseSync(dbPath)
        db.prepare('UPDATE patient SET name = ? WHERE id = ?').run(
            'Broken',
            broken
        )
        db.close()
        const consoleError = jest
            .spyOn(console, 'error')
            .mockImplementation(() => undefined)

        const loaded = await getAllPatients()

        expect(loaded.map((patient) => patient.id)).toEqual([first, last])
        expect(consoleError).toHaveBeenCalledTimes(1)
        consoleError.mockRestore()
    })

    test('loads ids and numeric values as numbers', async () => {
        const id = await savePatient(fullPatient(FormType.parotidMalignant))

        const loaded = await loadSorted(id)

        for (const field of [
            'id',
            'vek_pri_diagnoze',
            'pocet_cigaret_denne',
            'id_edition',
            't_klasifikace_klinicka_id',
            'tnm_klasifikace_patologicka_id',
        ]) {
            expect(typeof loaded[field]).toBe('number')
        }
    })

    test('loads the surgical therapy saved by the form as "surgical"', async () => {
        const id = await savePatient({
            form_type: FormType.parotidMalignant,
            typ_terapie: 'chirurgical',
        })

        expect((await loadSorted(id)).typ_terapie).toBe('surgical')
        expect(dumpPatientRows(dbPath, id).patient).toEqual([
            expect.objectContaining({ therapy_type: 'chirurgical' }),
        ])
    })

    test('assigns increasing ids to new patients', async () => {
        const first = await savePatient(fullPatient(FormType.parotidBenign))
        const second = await savePatient(fullPatient(FormType.parotidBenign))

        expect([first, second]).toEqual([1, 2])
    })
})

describe('changing the gland type of a patient', () => {
    test.each([
        [
            'parotid malignant',
            'submandibular malignant',
            FormType.parotidMalignant,
            FormType.submandibularMalignant,
        ],
        [
            'parotid malignant',
            'parotid benign',
            FormType.parotidMalignant,
            FormType.parotidBenign,
        ],
        [
            'submandibular benign',
            'sublingual malignant',
            FormType.submandibularBenign,
            FormType.sublingualMalignant,
        ],
    ])('from %s to %s', async (_from, _to, fromType, toType) => {
        const id = await savePatient(fullPatient(fromType))

        const savedId = await savePatient({ ...fullPatient(toType), id })

        expect(savedId).toBe(id)
        expect(await loadSorted(id)).toMatchSnapshot()
        expect(dumpPatientRows(dbPath, id)).toMatchSnapshot('rows')
    })
})

describe('deleting a patient', () => {
    const saveStudy = () =>
        insertStudy({
            nazev_studie: 'Synthetic study',
            typ_studie: StudyTypeEnum.special,
        })

    test.each(FORM_TYPES)(
        'leaves no rows of a deleted %s patient',
        async (_name, formType) => {
            const study = { id: await saveStudy() }
            await savePatientWithStudies(fullPatient(formType), [study])
            const before = dumpContents(dbPath)
            const deletedId = await savePatientWithStudies(
                fullPatient(formType),
                [study]
            )

            const deleted = await deletePatientWithStudies({ id: deletedId })

            expect(deleted).toBe(true)
            expect(await getPatient(deletedId)).toBeNull()
            expect(omit(dumpContents(dbPath), 'sqlite_sequence')).toEqual(
                omit(before, 'sqlite_sequence')
            )
        }
    )

    test('removes staging in every TNM edition and keeps other patients', async () => {
        const studyId = await saveStudy()
        const study = { id: studyId }
        const keptId = await savePatientWithStudies(
            fullPatient(FormType.submandibularMalignant),
            [study]
        )
        const before = dumpContents(dbPath)
        const deletedId = await savePatientWithStudies(
            fullPatient(FormType.parotidMalignant),
            [study]
        )
        await savePatient({
            ...fullPatient(FormType.parotidMalignant),
            id: deletedId,
            id_edition: TNM8.edition,
            t_klasifikace_klinicka_id: TNM8.T1,
        })
        const rowCounts = Object.fromEntries(
            Object.entries(dumpPatientRows(dbPath, deletedId)).map(
                ([table, rows]) => [table, rows.length]
            )
        )
        expect(rowCounts).toEqual({
            patient: 1,
            malignant_patient: 1,
            benign_patient: 0,
            malignant_parotid_specific: 1,
            malignant_submandibular_specific: 0,
            biopsy_result: 2,
            histopathology: 1,
            patient_staging: 2,
            attachment: 2,
            is_in_study: 1,
            ml_prediction: 0,
        })

        await deletePatientWithStudies({ id: deletedId })

        expect(omit(dumpContents(dbPath), 'sqlite_sequence')).toEqual(
            omit(before, 'sqlite_sequence')
        )
        expect(dumpPatientRows(dbPath, keptId).is_in_study).toEqual([
            { id_study: studyId, id_patient: keptId },
        ])
    })
})
