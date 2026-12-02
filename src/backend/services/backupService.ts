import { dialog } from 'electron'
import fs from 'fs'
import { initSchema } from '../dbManager'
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

    fs.copyFileSync(getDbPath(), result.filePath)
}

export const restoreBackup = async (): Promise<void> => {
    const result = await dialog.showOpenDialog({
        title: 'Obnova',
        properties: ['openFile'],
        filters: [{ name: 'SQlite', extensions: ['sqlite'] }],
    })

    if (result.canceled) {
        return
    }

    fs.copyFileSync(result.filePaths[0], getDbPath())

    initSchema()
}
