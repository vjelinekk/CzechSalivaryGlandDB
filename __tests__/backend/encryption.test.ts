import { FormType } from '../../src/backend/constants'
import { setEncryptionKey } from '../../src/backend/utils/encryption'
import {
    getPatient,
    savePatient,
} from '../../src/backend/services/patientService'
import {
    insertPassword,
    insertPasswordRow,
    insertUsingEncryption,
    isEncryptionEnabled,
    isPasswordSet,
    validatePassword,
} from '../../src/backend/repositories/passwordRepository'
import {
    DB_V3_0_9,
    DB_V3_0_9_KEY,
    DB_V3_0_9_PASSWORD,
} from '../fixtures/dbV309'
import { fullPatient } from '../fixtures/syntheticPatients'
import { dumpContents, dumpPatientRows } from './helpers/sqliteInspector'
import { closeTempDb, openTempDb } from './helpers/tempDb'

const TEST_KEY =
    'ffeeddccbbaa99887766554433221100ffeeddccbbaa99887766554433221100'
const TEST_PASSWORD = 'synthetic-password'
const ENCRYPTED_VALUE = /^[0-9a-f]+:[0-9a-f]{32}$/
const SENSITIVE_DATA = {
    jmeno: 'Synthetic',
    prijmeni: 'Patient',
    rodne_cislo: '0000000000',
}
const ENCRYPTED_COLUMNS = {
    name: expect.stringMatching(ENCRYPTED_VALUE),
    surname: expect.stringMatching(ENCRYPTED_VALUE),
    personal_identification_number: expect.stringMatching(ENCRYPTED_VALUE),
}

let dbPath: string

afterEach(async () => {
    setEncryptionKey('')
    await closeTempDb(dbPath)
})

const sensitiveColumns = (patientId: number) => {
    const [row] = dumpPatientRows(dbPath, patientId).patient
    return {
        name: row.name,
        surname: row.surname,
        personal_identification_number: row.personal_identification_number,
    }
}

const loadSensitiveData = (ids: number[]) =>
    Promise.all(
        ids.map(async (id) => {
            const { jmeno, prijmeni, rodne_cislo } = await getPatient(id)
            return { id, jmeno, prijmeni, rodne_cislo }
        })
    )

describe('patient data encryption', () => {
    beforeEach(async () => {
        dbPath = await openTempDb()
    })

    test('stores name, surname and birth number encrypted and loads them as plaintext', async () => {
        setEncryptionKey(TEST_KEY)
        const id = await savePatient(
            fullPatient(FormType.parotidMalignant, SENSITIVE_DATA)
        )

        const stored = sensitiveColumns(id)
        expect(stored).toEqual(ENCRYPTED_COLUMNS)
        expect(Object.values(stored).join()).not.toMatch(
            /Synthetic|Patient|0000000000/
        )
        expect(await getPatient(id)).toEqual(
            expect.objectContaining(SENSITIVE_DATA)
        )
    })

    test('encrypts the same value differently every time', async () => {
        setEncryptionKey(TEST_KEY)

        const first = await savePatient(fullPatient(FormType.parotidBenign))
        const second = await savePatient(fullPatient(FormType.parotidBenign))

        expect(sensitiveColumns(first).name).not.toBe(
            sensitiveColumns(second).name
        )
    })

    test('keeps the values encrypted when a patient is updated', async () => {
        setEncryptionKey(TEST_KEY)
        const id = await savePatient(fullPatient(FormType.submandibularBenign))

        await savePatient(
            fullPatient(FormType.submandibularBenign, {
                id,
                jmeno: 'Changed',
            })
        )

        expect(sensitiveColumns(id)).toEqual(ENCRYPTED_COLUMNS)
        expect(await getPatient(id)).toEqual(
            expect.objectContaining({ jmeno: 'Changed' })
        )
    })

    test('stores the values as "value:" without an encryption key', async () => {
        setEncryptionKey('')
        const id = await savePatient(
            fullPatient(FormType.sublingualMalignant, SENSITIVE_DATA)
        )

        expect(sensitiveColumns(id)).toEqual({
            name: 'Synthetic:',
            surname: 'Patient:',
            personal_identification_number: '0000000000:',
        })
        expect(await getPatient(id)).toEqual(
            expect.objectContaining(SENSITIVE_DATA)
        )
    })

    test('leaves empty values empty', async () => {
        setEncryptionKey(TEST_KEY)
        const id = await savePatient({ form_type: FormType.parotidMalignant })

        expect(sensitiveColumns(id)).toEqual({
            name: null,
            surname: null,
            personal_identification_number: null,
        })
        expect(await getPatient(id)).toEqual(
            expect.objectContaining({
                jmeno: null,
                prijmeni: null,
                rodne_cislo: null,
            })
        )
    })
})

describe('patients of a v3.0.9 database', () => {
    beforeEach(async () => {
        dbPath = await openTempDb(DB_V3_0_9)
    })

    test('decrypts the encrypted patients with their key', async () => {
        setEncryptionKey(DB_V3_0_9_KEY)

        expect(await loadSensitiveData([4, 5, 6])).toEqual([
            {
                id: 4,
                jmeno: 'Synteticky4',
                prijmeni: 'Pacient4',
                rodne_cislo: '000000/0004',
            },
            {
                id: 5,
                jmeno: 'Synteticky5',
                prijmeni: 'Pacient5',
                rodne_cislo: '000000/0005',
            },
            {
                id: 6,
                jmeno: 'Synteticky6',
                prijmeni: 'Pacient6',
                rodne_cislo: '000000/0006',
            },
        ])
    })

    test('loads the unencrypted patients without a key', async () => {
        setEncryptionKey('')

        expect(await loadSensitiveData([1, 2, 3])).toEqual([
            {
                id: 1,
                jmeno: 'Synteticky1',
                prijmeni: 'Pacient1',
                rodne_cislo: '000000/0001',
            },
            {
                id: 2,
                jmeno: 'Synteticky2',
                prijmeni: 'Pacient2',
                rodne_cislo: '000000/0002',
            },
            {
                id: 3,
                jmeno: null,
                prijmeni: 'Pacient3',
                rodne_cislo: '000000/0003',
            },
        ])
    })

    test('validates the password of the database', async () => {
        expect(await validatePassword(DB_V3_0_9_PASSWORD)).toBe(true)
        expect(await validatePassword('wrong-password')).toBe(false)
        expect(await isPasswordSet()).toBe(true)
        expect(await isEncryptionEnabled()).toBe(true)
    })
})

describe('password', () => {
    beforeEach(async () => {
        dbPath = await openTempDb()
    })

    test('is not set on a new database', async () => {
        expect(await isPasswordSet()).toBeNull()
        expect(await isEncryptionEnabled()).toBeNull()
        expect(await validatePassword('')).toBe(false)
        expect(await validatePassword(TEST_PASSWORD)).toBe(false)
    })

    test('validates the password saved with encryption enabled', async () => {
        await insertPasswordRow(TEST_PASSWORD, true)

        expect(await validatePassword(TEST_PASSWORD)).toBe(true)
        expect(await validatePassword('wrong-password')).toBe(false)
        expect(await validatePassword('')).toBe(false)
        expect(await isPasswordSet()).toBe(true)
        expect(await isEncryptionEnabled()).toBe(true)
    })

    test('stores a SHA-256 hash, not the password', async () => {
        await insertPasswordRow(TEST_PASSWORD, false)

        expect(dumpContents(dbPath).password).toEqual([
            {
                id: 1,
                password: expect.stringMatching(/^[0-9a-f]{64}$/),
                using_encryption: 0,
            },
        ])
        expect(JSON.stringify(dumpContents(dbPath).password)).not.toContain(
            TEST_PASSWORD
        )
        expect(await isEncryptionEnabled()).toBe(false)
    })

    test('records disabled encryption without a password', async () => {
        await insertUsingEncryption(false)

        expect(await isEncryptionEnabled()).toBe(false)
        expect(await isPasswordSet()).toBe(false)
        expect(dumpContents(dbPath).password).toEqual([
            { id: 1, password: null, using_encryption: 0 },
        ])
    })

    test('does not replace a password that is already set', async () => {
        await insertPasswordRow(TEST_PASSWORD, true)

        await insertPassword('other-password')

        expect(await validatePassword(TEST_PASSWORD)).toBe(true)
        expect(await validatePassword('other-password')).toBe(false)
        expect(dumpContents(dbPath).password).toHaveLength(1)
    })
})
