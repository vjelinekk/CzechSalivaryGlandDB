import fs from 'fs'
import os from 'os'
import path from 'path'
import { Worker } from 'worker_threads'
import { closeDb, getDb, initSchema, openDb } from '../../src/backend/dbManager'
import { insertStudy } from '../../src/backend/repositories/studyRepository'
import { StudyTypeEnum } from '../../src/ipc/dtos/enums/StudyTypeEnum'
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

// Databases from v3.0.9 and older do not have these indexes yet.
const ADDED_INDEXES = ['idx_attachment_patient', 'idx_patient_staging_patient']

const isAdded = ({ name }: { name?: unknown }) =>
    ADDED_INDEXES.includes(name as string)

const withoutAddedIndexes = (schema: ReturnType<typeof describeSchema>) => ({
    ...schema,
    objects: schema.objects.filter((object) => !isAdded(object)),
    indexes: Object.fromEntries(
        Object.entries(schema.indexes).map(([table, indexes]) => [
            table,
            indexes.filter((index) => !isAdded(index)),
        ])
    ),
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

        expect(withoutAddedIndexes(describeSchema(dbPath))).toEqual(
            withoutAddedIndexes(describeSchema(BUNDLED_DB))
        )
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
        expect(after.contents).toEqual(before.contents)
        expect(withoutAddedIndexes(after.schema)).toEqual(before.schema)
        expect(
            after.schema.objects.filter(isAdded).map((index) => index.name)
        ).toEqual(ADDED_INDEXES)
        expect(after.contents.patient).toHaveLength(6)
        expect(after.contents.password).toHaveLength(1)
        expect(after.contents.is_in_study).toHaveLength(3)
    })
})

// Holds a write lock on the database from another thread for a moment.
const lockBriefly = async (file: string) => {
    const worker = new Worker(
        `const { DatabaseSync } = require('node:sqlite')
        const { parentPort, workerData } = require('worker_threads')
        const db = new DatabaseSync(workerData, { timeout: 1000 })
        db.exec('BEGIN IMMEDIATE')
        parentPort.postMessage('locked')
        setTimeout(() => {
            db.exec('COMMIT')
            db.close()
        }, 200)`,
        { eval: true, workerData: file }
    )
    const released = new Promise((resolve) => worker.once('exit', resolve))
    await new Promise((resolve) => worker.once('message', resolve))
    return { released }
}

describe('database access', () => {
    test('waits for a short lock held by another connection', async () => {
        await openDb(dbPath)
        const { released } = await lockBriefly(dbPath)

        const id = await insertStudy({
            nazev_studie: 'Synthetic study',
            typ_studie: StudyTypeEnum.special,
        })

        expect(id).toBe(1)
        await released
    })

    test('fails with a clear error when the database is not open', () => {
        expect(() => getDb()).toThrow(NOT_OPEN_ERROR)
    })

    test('fails with a clear error after the database is closed', async () => {
        await openDb(dbPath)
        await closeDb()

        expect(() => getDb()).toThrow(NOT_OPEN_ERROR)
    })
})
