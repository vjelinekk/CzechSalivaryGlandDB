import fs from 'fs'
import os from 'os'
import path from 'path'
import { closeDb, openDb } from '../../../src/backend/dbManager'

// Opens a fresh database in a temporary folder; returns its path.
export const openTempDb = async (): Promise<string> => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'csgdb-test-'))
    const dbPath = path.join(tempDir, 'db.sqlite')
    await openDb(dbPath)
    return dbPath
}

export const closeTempDb = async (dbPath: string): Promise<void> => {
    await closeDb()
    fs.rmSync(path.dirname(dbPath), { recursive: true, force: true })
}
