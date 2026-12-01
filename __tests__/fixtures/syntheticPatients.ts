// Synthetic patients for backend tests. No real patient data.
import { FormType } from '../../src/backend/constants'
import { PatientDto } from '../../src/ipc/dtos/PatientDto'
import { StudyTypeEnum } from '../../src/ipc/dtos/enums/StudyTypeEnum'

// Value ids seeded by initSchema().
export const TNM8 = {
    edition: 1,
    T1: 2,
    T2: 3,
    T4a: 5,
    T4b: 6,
    N0: 7,
    N1: 8,
    N2b: 10,
    M0: 14,
    M1: 15,
    stageI: 16,
    stageII: 17,
    stageIII: 18,
    stageIVB: 20,
    stageIVC: 21,
}

export const TNM9 = {
    edition: 2,
    T1: 101,
    T2: 102,
    T3: 103,
    T4: 104,
    N0: 105,
    N1: 106,
    N2: 107,
    M0: 108,
    M1: 109,
    stageI: 110,
    stageII: 111,
    stageIIIA: 112,
    stageIIIB: 113,
    stageIV: 114,
}

const isMalignant = (formType: FormType) =>
    formType === FormType.parotidMalignant ||
    formType === FormType.submandibularMalignant ||
    formType === FormType.sublingualMalignant

const baseFields = (formType: FormType): PatientDto => ({
    form_type: formType,
    jmeno: 'Synthetic',
    prijmeni: `Patient ${formType}`,
    id_pacient: `SYN-${formType}`,
    rodne_cislo: '0000000000',
    vek_pri_diagnoze: 61,
    pohlavi: 'female',
    kraj: 'Synthetic region',
    jine_nadorove_onemocneni_v_oa: 'yes',
    specifikace_mista_vyskytu_jineho_karcinomu: 'skin',
    jine_onemocneni_velkych_slinnych_zlaz_v_oa: 'yes',
    specifikace_onemocneni: 'sialolithiasis',
    koureni: 'yes',
    pocet_cigaret_denne: 10,
    jak_dlouho_kouri: 12.5,
    pocet_balickoroku: 6.25,
    abusus_alkoholu: 'no',
    rok_diagnozy: '2019-03-14',
    strana_nalezu: 'left',
    diagnosticke_metody: 'ultrasound,mri',
    fnab: 'yes',
    vysledek_fnab: 'suspicious',
    core_biopsie: 'yes',
    otevrena_biopsie: 'yes',
    velikost_nadoru_histopatologie: 32,
    okraj_resekce_histopatologie: 'R1',
    lymfovaskularni_invaze_histopatologie: 'yes',
    perineuralni_invaze_histopatologie: 'no',
    pocet_lymfatickych_uzlin_s_metastazou_histopatologie: '2',
    extranodalni_sireni_histopatologie: 'yes',
    extranodalni_sireni_vysledek_histopatologie: 'ENEmi (≤2 mm)',
    prokazane_vzdalene_metastazy_histopatologie: 'yes',
    misto_vyskytu_vzdalene_metastazy_histopatologie: 'lung',
    datum_zahajeni_lecby: '2019-04-02',
    typ_terapie: 'surgical',
    rozsah_chirurgicke_lecby: 'total',
    datum_prvni_kontroly_po_lecbe: '2019-06-01',
    perzistence: 'yes',
    datum_prokazani_perzistence: '2019-07-01',
    recidiva: 'yes',
    datum_prokazani_recidivy: '2021-02-10',
    stav: 'deceased',
    datum_umrti: '2022-08-30',
    posledni_kontrola: '2022-05-15',
    planovana_kontrola: '2022-11-15',
    poznamky: 'Synthetic note',
    attachments: 'C:\\synthetic\\a.pdf,C:\\synthetic\\b.png',
})

const malignantFields: PatientDto = {
    core_vysledek: 'mucoepidermoid-carcinoma',
    otevrena_vysledek: 'acinic-cell-carcinoma',
    histopatologie_vysledek: 'mucoepidermoid-carcinoma',
    mukoepidermoidni_karcinom_histopatologie: 'high-grade',
    blokova_krcni_disekce: 'yes',
    strana_blokove_krcni_disekce: 'left',
    typ_nd: 'selective',
    rozsah_nd: 'I-III',
    adjuvantni_terapie: 'radiotherapy',
    typ_nechirurgicke_terapie: 'chemotherapy',
    t_klasifikace_klinicka_id: TNM9.T3,
    n_klasifikace_klinicka_id: TNM9.N1,
    m_klasifikace_klinicka_id: TNM9.M0,
    tnm_klasifikace_klinicka_id: TNM9.stageIIIB,
    t_klasifikace_patologicka_id: TNM9.T4,
    n_klasifikace_patologicka_id: TNM9.N2,
    m_klasifikace_patologicka_id: TNM9.M1,
    tnm_klasifikace_patologicka_id: TNM9.stageIV,
}

const benignFields: PatientDto = {
    core_vysledek: 'warthin-tumor',
    otevrena_vysledek: 'pleomorphic-adenoma',
    histopatologie_vysledek: 'pleomorphic-adenoma',
}

const glandFields: Record<FormType, PatientDto> = {
    [FormType.parotidMalignant]: {
        funkce_n_vii_dle_h_b_predoperacne: 'I',
        funkce_n_vii_dle_h_b_pooperacne: 'III',
        pooperacni_komplikace: 'salivary-fistula',
        jine_pooperacni_komplikace: 'synthetic complication',
    },
    [FormType.submandibularMalignant]: {
        funkce_n_vii_dle_h_b_predoperacne: 'I',
        funkce_n_vii_dle_h_b_pooperacne: 'II',
    },
    [FormType.sublingualMalignant]: {},
    [FormType.parotidBenign]: {
        funkce_n_vii_dle_h_b_predoperacne: 'I',
        funkce_n_vii_dle_h_b_pooperacne: 'II',
        pooperacni_komplikace: 'hematoma',
        jine_pooperacni_komplikace: 'synthetic complication',
        doporuceno_dalsi_sledovani: 'yes',
    },
    [FormType.submandibularBenign]: {
        funkce_n_vii_dle_h_b_predoperacne: 'I',
        funkce_n_vii_dle_h_b_pooperacne: 'I',
        pooperacni_komplikace: 'none',
        jine_pooperacni_komplikace: 'synthetic complication',
        doporuceno_dalsi_sledovani: 'no',
    },
}

export const fullPatient = (
    formType: FormType,
    overrides: PatientDto = {}
): PatientDto => ({
    ...baseFields(formType),
    ...(isMalignant(formType) ? malignantFields : benignFields),
    ...glandFields[formType],
    ...overrides,
})

// Some values of fullPatient() are not what the forms save (e.g. 'left'
// instead of 'side-left'). The XLSX import translates values back to the
// form's keys, so XLSX tests use the form's values.
export const formPatient = (
    formType: FormType,
    overrides: PatientDto = {}
): PatientDto =>
    fullPatient(formType, {
        strana_nalezu: 'side-left',
        diagnosticke_metody: 'method-uz,method-mri',
        vysledek_fnab: 'suspected-malignancy',
        rozsah_chirurgicke_lecby:
            formType === FormType.parotidMalignant ||
            formType === FormType.parotidBenign
                ? 'parotidectomy-i'
                : 'external-extirpation',
        extranodalni_sireni_vysledek_histopatologie: 'ENEmi-2mm-or-less',
        ...(isMalignant(formType)
            ? {
                  okraj_resekce_histopatologie: 'r1',
                  strana_blokove_krcni_disekce: 'same-side',
                  typ_nd:
                      formType === FormType.sublingualMalignant
                          ? 'elective-cN0'
                          : 'elective-cn0',
                  rozsah_nd: 'ia,iib,iii',
                  adjuvantni_terapie: 'rt',
                  typ_nechirurgicke_terapie: 'chrt',
              }
            : // The benign form saves the translated label of the margin.
              { okraj_resekce_histopatologie: 'R1' }),
        ...overrides,
    })

const staging = (
    clinical: [number, number, number, number?],
    pathological: [number?, number?, number?, number?] = []
): PatientDto => ({
    t_klasifikace_klinicka_id: clinical[0],
    n_klasifikace_klinicka_id: clinical[1],
    m_klasifikace_klinicka_id: clinical[2],
    tnm_klasifikace_klinicka_id: clinical[3],
    t_klasifikace_patologicka_id: pathological[0],
    n_klasifikace_patologicka_id: pathological[1],
    m_klasifikace_patologicka_id: pathological[2],
    tnm_klasifikace_patologicka_id: pathological[3],
})

// Dataset for statistics, saved in this order (ids 1–12). `studies` are
// indexes into STATISTICS_STUDIES.
export const STATISTICS_STUDIES = [
    {
        nazev_studie: 'Synthetic special study',
        typ_studie: StudyTypeEnum.special,
    },
    {
        nazev_studie: 'Synthetic parotid study',
        typ_studie: StudyTypeEnum.parotid,
    },
]

export const STATISTICS_DATASET: { patient: PatientDto; studies: number[] }[] =
    [
        {
            // 1
            studies: [0],
            patient: {
                form_type: FormType.parotidMalignant,
                pohlavi: 'female',
                vek_pri_diagnoze: 45,
                histopatologie_vysledek: 'mucoepidermoid-carcinoma',
                mukoepidermoidni_karcinom_histopatologie: 'low-grade',
                typ_terapie: 'chirurgical',
                perzistence: 'no',
                recidiva: 'no',
                stav: 'alive',
                rok_diagnozy: '2018-01-10',
                posledni_kontrola: '2023-01-10',
                ...staging([TNM9.T1, TNM9.N0, TNM9.M0, TNM9.stageI]),
            },
        },
        {
            // 2
            studies: [1],
            patient: {
                form_type: FormType.parotidMalignant,
                pohlavi: 'male',
                vek_pri_diagnoze: 70,
                histopatologie_vysledek: 'mucoepidermoid-carcinoma',
                mukoepidermoidni_karcinom_histopatologie: 'high-grade',
                typ_terapie: 'chirurgical',
                perzistence: 'no',
                recidiva: 'yes',
                datum_prokazani_recidivy: '2019-09-01',
                stav: 'deceased',
                datum_umrti: '2020-06-01',
                rok_diagnozy: '2018-05-20',
                posledni_kontrola: '2020-03-01',
                ...staging(
                    [TNM9.T3, TNM9.N1, TNM9.M0, TNM9.stageIIIB],
                    [TNM9.T3, TNM9.N1, TNM9.M0, TNM9.stageIIIB]
                ),
            },
        },
        {
            // 3
            studies: [1],
            patient: {
                form_type: FormType.parotidMalignant,
                pohlavi: 'male',
                vek_pri_diagnoze: 58,
                histopatologie_vysledek: 'adenoid-cystic-carcinoma',
                adenoidne_cysticky_karcinom_histopatologie:
                    'more-than-30-solid-component',
                typ_terapie: 'non-surgical',
                perzistence: 'yes',
                recidiva: 'no',
                stav: 'alive',
                rok_diagnozy: '2019-11-05',
                posledni_kontrola: '2024-02-20',
                ...staging(
                    [TNM9.T2, TNM9.N0, TNM9.M0, TNM9.stageII],
                    [TNM9.T3, TNM9.N0, TNM9.M0, TNM9.stageIIIA]
                ),
            },
        },
        {
            // 4
            studies: [0],
            patient: {
                form_type: FormType.submandibularMalignant,
                pohlavi: 'female',
                vek_pri_diagnoze: 52,
                histopatologie_vysledek: 'adenoid-cystic-carcinoma',
                typ_terapie: 'chirurgical',
                perzistence: 'no',
                recidiva: 'yes',
                datum_prokazani_recidivy: '2021-03-03',
                stav: 'alive',
                rok_diagnozy: '2019-02-02',
                posledni_kontrola: '2023-06-30',
                ...staging([TNM9.T2, TNM9.N0, TNM9.M0, TNM9.stageII]),
            },
        },
        {
            // 5
            studies: [],
            patient: {
                form_type: FormType.submandibularMalignant,
                pohlavi: 'male',
                vek_pri_diagnoze: 77,
                histopatologie_vysledek: 'acinic-cell-carcinoma',
                typ_terapie: 'non-surgical',
                perzistence: 'yes',
                recidiva: 'no',
                stav: 'deceased',
                datum_umrti: '2022-12-12',
                rok_diagnozy: '2020-01-15',
                ...staging([TNM9.T4, TNM9.N2, TNM9.M1, TNM9.stageIV]),
            },
        },
        {
            // 6: no diagnosis date
            studies: [],
            patient: {
                form_type: FormType.sublingualMalignant,
                pohlavi: 'female',
                vek_pri_diagnoze: 39,
                histopatologie_vysledek: 'mucoepidermoid-carcinoma',
                mukoepidermoidni_karcinom_histopatologie: 'intermediate-grade',
                typ_terapie: 'chirurgical',
                perzistence: 'no',
                recidiva: 'no',
                stav: 'alive',
                posledni_kontrola: '2024-01-01',
                ...staging([TNM9.T1, TNM9.N1, TNM9.M0, TNM9.stageIIIA]),
            },
        },
        {
            // 7: staged in TNM8, state unknown
            studies: [],
            patient: {
                form_type: FormType.parotidMalignant,
                pohlavi: 'female',
                vek_pri_diagnoze: 64,
                histopatologie_vysledek: 'acinic-cell-carcinoma',
                typ_terapie: 'not-indicated',
                rok_diagnozy: '2021-07-07',
                posledni_kontrola: '2022-07-07',
                id_edition: TNM8.edition,
                ...staging([TNM8.T1, TNM8.N0, TNM8.M0, TNM8.stageI]),
            },
        },
        {
            // 8: no histopathology, no staging
            studies: [0],
            patient: {
                form_type: FormType.parotidMalignant,
                pohlavi: 'male',
                vek_pri_diagnoze: 50,
                typ_terapie: 'chirurgical',
                perzistence: 'no',
                recidiva: 'no',
                stav: 'alive',
                rok_diagnozy: '2022-02-02',
            },
        },
        {
            // 9
            studies: [0],
            patient: {
                form_type: FormType.parotidBenign,
                pohlavi: 'female',
                vek_pri_diagnoze: 41,
                histopatologie_vysledek: 'pleomorphic-adenoma',
                typ_terapie: 'chirurgical',
                perzistence: 'no',
                recidiva: 'no',
                stav: 'alive',
                rok_diagnozy: '2017-04-04',
                posledni_kontrola: '2020-04-04',
            },
        },
        {
            // 10
            studies: [1],
            patient: {
                form_type: FormType.parotidBenign,
                pohlavi: 'male',
                vek_pri_diagnoze: 66,
                histopatologie_vysledek: 'warthin-tumor',
                typ_terapie: 'chirurgical',
                perzistence: 'no',
                recidiva: 'yes',
                datum_prokazani_recidivy: '2019-01-01',
                stav: 'alive',
                rok_diagnozy: '2016-06-06',
            },
        },
        {
            // 11
            studies: [],
            patient: {
                form_type: FormType.submandibularBenign,
                pohlavi: 'female',
                vek_pri_diagnoze: 33,
                histopatologie_vysledek: 'pleomorphic-adenoma',
                typ_terapie: 'chirurgical',
                perzistence: 'no',
                recidiva: 'no',
                stav: 'alive',
                rok_diagnozy: '2021-09-09',
            },
        },
        {
            // 12
            studies: [],
            patient: {
                form_type: FormType.submandibularMalignant,
                pohlavi: 'male',
                vek_pri_diagnoze: 68,
                histopatologie_vysledek: 'mucoepidermoid-carcinoma',
                mukoepidermoidni_karcinom_histopatologie: 'high-grade',
                typ_terapie: 'chirurgical',
                perzistence: 'yes',
                recidiva: 'yes',
                datum_prokazani_recidivy: '2021-12-01',
                stav: 'deceased',
                datum_umrti: '2023-03-15',
                rok_diagnozy: '2020-10-10',
                posledni_kontrola: '2023-01-20',
                ...staging([TNM9.T3, TNM9.N2, TNM9.M0, TNM9.stageIIIB]),
            },
        },
    ]
