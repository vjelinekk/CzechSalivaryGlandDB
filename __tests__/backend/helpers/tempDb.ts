import fs from 'fs'
import os from 'os'
import path from 'path'
import { closeDb, openDb } from '../../../src/backend/dbManager'

// Opens a database in a temporary folder, fresh or as a copy of `source`;
// returns its path.
export const openTempDb = async (source?: string): Promise<string> => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'csgdb-test-'))
    const dbPath = path.join(tempDir, 'db.sqlite')
    if (source) fs.copyFileSync(source, dbPath)
    await openDb(dbPath)
    return dbPath
}

export const closeTempDb = async (dbPath: string): Promise<void> => {
    await closeDb()
    fs.rmSync(path.dirname(dbPath), { recursive: true, force: true })
}
