// Reads a database file through node:sqlite, independently of the driver
// the application uses, so the tests survive a driver swap unchanged.
import { DatabaseSync } from 'node:sqlite'

type Row = Record<string, unknown>

const SEED_TABLES = [
    'histology_type',
    'histology_subtype',
    'tnm_edition',
    'tnm_value_definition',
    'tnm_stage_rule',
]

const toPlain = (row: object): Row => ({ ...row })

const readDb = <T>(dbPath: string, read: (db: DatabaseSync) => T): T => {
    const db = new DatabaseSync(dbPath, { readOnly: true })
    try {
        return read(db)
    } finally {
        db.close()
    }
}

const queryAll = (db: DatabaseSync, sql: string): Row[] =>
    db.prepare(sql).all().map(toPlain)

const tableNames = (db: DatabaseSync): string[] =>
    queryAll(
        db,
        `SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name`
    ).map((row) => row.name as string)

export const describeSchema = (dbPath: string) =>
    readDb(dbPath, (db) => {
        const tables = tableNames(db)
        return {
            objects: queryAll(
                db,
                `SELECT type, name, tbl_name, sql FROM sqlite_master ORDER BY type, name`
            ),
            columns: Object.fromEntries(
                tables.map((table) => [
                    table,
                    queryAll(db, `PRAGMA table_info("${table}")`),
                ])
            ),
            indexes: Object.fromEntries(
                tables.map((table) => [
                    table,
                    queryAll(db, `PRAGMA index_list("${table}")`)
                        .map((index) => ({
                            name: index.name,
                            unique: index.unique,
                            origin: index.origin,
                            partial: index.partial,
                            columns: queryAll(
                                db,
                                `PRAGMA index_info("${index.name}")`
                            ).map((column) => column.name),
                        }))
                        .sort((a, b) =>
                            String(a.name).localeCompare(String(b.name))
                        ),
                ])
            ),
            seedCounts: Object.fromEntries(
                SEED_TABLES.map((table) => [
                    table,
                    queryAll(db, `SELECT COUNT(*) AS count FROM "${table}"`)[0]
                        .count,
                ])
            ),
        }
    })

export const dumpContents = (dbPath: string): Record<string, Row[]> =>
    readDb(dbPath, (db) =>
        Object.fromEntries(
            tableNames(db).map((table) => [
                table,
                queryAll(db, `SELECT * FROM "${table}" ORDER BY rowid`),
            ])
        )
    )
