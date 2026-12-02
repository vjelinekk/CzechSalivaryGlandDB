import fs from 'fs'
import os from 'os'
import path from 'path'
import { closeDb, getDb, initSchema, openDb } from '../../src/backend/dbManager'
import { describeSchema, dumpContents } from './helpers/sqliteInspector'

const BUNDLED_DB = path.resolve(__dirname, '../../db.sqlite')
const FIXTURE_V3_0_9 = path.resolve(__dirname, '../fixtures/db-v3.0.9.sqlite')
const NOT_OPEN_ERROR = 'Database is not open. Call openDb() first.'

let tempDir: string
let dbPath: string

beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'csgdb-schema-'))
    dbPath = path.join(tempDir, 'db.sqlite')
})

afterEach(async () => {
    await closeDb()
    fs.rmSync(tempDir, { recursive: true, force: true })
})

const snapshotDatabase = (file: string) => ({
    schema: describeSchema(file),
    contents: dumpContents(file),
})

describe('initSchema', () => {
    test('builds the schema and seed data on an empty file', async () => {
        await openDb(dbPath)

        const schema = describeSchema(dbPath)

        expect(schema).toMatchSnapshot()
        for (const count of Object.values(schema.seedCounts)) {
            expect(typeof count).toBe('number')
            expect(count).toBeGreaterThan(0)
        }
    })

    test('builds the same schema as the bundled db.sqlite', async () => {
        await openDb(dbPath)

        expect(describeSchema(dbPath)).toEqual(describeSchema(BUNDLED_DB))
    })

    test('changes nothing when run again', async () => {
        await openDb(dbPath)
        const afterFirstRun = snapshotDatabase(dbPath)

        await initSchema()

        expect(snapshotDatabase(dbPath)).toEqual(afterFirstRun)
    })

    test('keeps the data of a database from v3.0.9', async () => {
        fs.copyFileSync(FIXTURE_V3_0_9, dbPath)
        const before = snapshotDatabase(dbPath)

        await openDb(dbPath)

        const after = snapshotDatabase(dbPath)
        expect(after).toEqual(before)
        expect(after.contents.patient).toHaveLength(6)
        expect(after.contents.password).toHaveLength(1)
        expect(after.contents.is_in_study).toHaveLength(3)
    })
})

describe('database access', () => {
    test('fails with a clear error when the database is not open', () => {
        expect(() => getDb()).toThrow(NOT_OPEN_ERROR)
    })

    test('fails with a clear error after the database is closed', async () => {
        await openDb(dbPath)
        await closeDb()

        expect(() => getDb()).toThrow(NOT_OPEN_ERROR)
    })
})
