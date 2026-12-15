import { backup, DatabaseSync } from 'node:sqlite'
import { dialog } from 'electron'
import {
    RestoreBackupResultDto,
    RestoreRejectionReason,
} from '../../ipc/dtos/RestoreBackupResultDto'
import { closeDb, getDb, hasCurrentSchema, openDb } from '../dbManager'
import { getDbPath } from '../dbPath'

export const createBackup = async (): Promise<void> => {
    const result = await dialog.showSaveDialog({
        title: 'Záloha',
        defaultPath: 'csgdb_backup.sqlite',
        filters: [{ name: 'SQlite', extensions: ['sqlite'] }],
    })

    if (result.canceled) {
        return
    }

    await backup(getDb(), result.filePath)
}

const openAndValidate = (
    source: DatabaseSync
): RestoreRejectionReason | null => {
    try {
        source.open()
        const check = source.prepare('PRAGMA integrity_check').get()
        if (check?.integrity_check !== 'ok') return 'corrupted'
        return hasCurrentSchema(source) ? null : 'incompatible'
    } catch (err) {
        console.error('Backup cannot be read:', err)
        return 'corrupted'
    }
}

// The database is closed meanwhile, so no other query can run on it.
const replaceDbWith = async (source: DatabaseSync): Promise<void> => {
    await closeDb()
    try {
        await backup(source, getDbPath())
    } finally {
        await openDb(getDbPath())
    }
}

export const restoreBackup = async (): Promise<RestoreBackupResultDto> => {
    const result = await dialog.showOpenDialog({
        title: 'Obnova',
        properties: ['openFile'],
        filters: [{ name: 'SQlite', extensions: ['sqlite'] }],
    })

    if (result.canceled) {
        return { status: 'canceled' }
    }

    const source = new DatabaseSync(result.filePaths[0], {
        readOnly: true,
        open: false,
    })
    try {
        const reason = openAndValidate(source)
        if (reason) {
            return { status: 'rejected', reason }
        }
        await replaceDbWith(source)
        return { status: 'restored' }
    } finally {
        if (source.isOpen) source.close()
    }
}
