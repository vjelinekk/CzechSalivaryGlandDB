import { closeDb, openDb } from './dbManager'
import { runQuery } from './repositories/dbHelpers'

// Opens an in-memory database through the app's driver so a packaged build
// can prove its native SQLite binding loads. Returns the process exit code.
export const runDbSmokeCheck = async (
    write: (line: string) => void
): Promise<number> => {
    try {
        await openDb(':memory:')
        let row: { version: string } | undefined
        try {
            row = await runQuery('SELECT sqlite_version() AS version')
        } finally {
            await closeDb()
        }
        write(`node ${process.versions.node}`)
        write(`sqlite ${row?.version}`)
        return 0
    } catch (err) {
        console.error('Database smoke check failed:', err)
        return 1
    }
}
