import path from 'path'
import { app } from 'electron'

export const getDbPath = (): string => {
    let base = app.getAppPath()
    if (app.isPackaged) {
        base = base.replace(`${path.sep}app.asar`, '')
    }
    return path.resolve(base, 'db.sqlite')
}
