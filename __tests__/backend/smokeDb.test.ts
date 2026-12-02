import { closeDb, getDb, openDb } from '../../src/backend/dbManager'
import { runDbSmokeCheck } from '../../src/backend/smokeDb'

afterEach(async () => {
    jest.restoreAllMocks()
    await closeDb()
})

describe('runDbSmokeCheck', () => {
    test('prints the Node and SQLite versions and succeeds', async () => {
        const lines: string[] = []

        const exitCode = await runDbSmokeCheck((line) => lines.push(line))

        expect(exitCode).toBe(0)
        expect(lines).toEqual([
            `node ${process.versions.node}`,
            expect.stringMatching(/^sqlite \d+\.\d+\.\d+$/),
        ])
    })

    test('leaves no database open', async () => {
        await runDbSmokeCheck(() => undefined)

        expect(() => getDb()).toThrow('Database is not open')
    })

    test('fails without printing versions when a database is already open', async () => {
        await openDb(':memory:')
        const lines: string[] = []
        jest.spyOn(console, 'error').mockImplementation(() => undefined)

        const exitCode = await runDbSmokeCheck((line) => lines.push(line))

        expect(exitCode).toBe(1)
        expect(lines).toEqual([])
    })
})
