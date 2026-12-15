import type { SQLInputValue, StatementSync } from 'node:sqlite'
import { getDb } from '../dbManager'

// node:sqlite binds every number as a float, which a TEXT column would store
// as "1.0", and rejects undefined and objects (e.g. formatted XLSX cells).
const toSqlValue = (value: unknown): SQLInputValue => {
    if (value === undefined || value === null) return null
    if (Number.isSafeInteger(value)) return BigInt(value as number)
    if (typeof value === 'object') return String(value)
    return value as SQLInputValue
}

const prepare = (query: string): StatementSync => getDb().prepare(query)

export const runQuery = <T>(
    query: string,
    params: unknown[] = []
): T | undefined => prepare(query).get(...params.map(toSqlValue)) as T

export const runQueryAll = <T>(query: string, params: unknown[] = []): T[] =>
    prepare(query).all(...params.map(toSqlValue)) as T[]

export const runWrite = (query: string, params: unknown[] = []): number =>
    Number(prepare(query).run(...params.map(toSqlValue)).changes)

export const runInsert = (
    tableName: string,
    data: Record<string, unknown>
): number => {
    const columns = Object.keys(data).filter((key) => data[key] !== undefined)
    const values = columns.map((key) => toSqlValue(data[key]))
    const placeholders = columns.map(() => '?').join(', ')

    const query = `INSERT INTO ${tableName} (${columns.join(', ')}) VALUES (${placeholders})`

    return Number(prepare(query).run(...values).lastInsertRowid)
}

export const runUpdate = (
    tableName: string,
    id: number,
    data: Record<string, unknown>,
    idColumn = 'id'
): number => {
    const columns = Object.keys(data).filter(
        (key) => key !== idColumn && data[key] !== undefined
    )
    const values = columns.map((key) => data[key])
    const setClause = columns.map((col) => `${col} = ?`).join(', ')

    return runWrite(
        `UPDATE ${tableName} SET ${setClause} WHERE ${idColumn} = ?`,
        [...values, id]
    )
}

export const runDelete = (
    tableName: string,
    id: number,
    idColumn = 'id'
): void => {
    runWrite(`DELETE FROM ${tableName} WHERE ${idColumn} = ?`, [id])
}

export const runDeleteWhere = (
    tableName: string,
    conditions: { column: string; value: unknown }[]
): void => {
    const whereClause = conditions.map((c) => `${c.column} = ?`).join(' AND ')
    runWrite(
        `DELETE FROM ${tableName} WHERE ${whereClause}`,
        conditions.map((c) => c.value)
    )
}

const isThenable = (value: unknown): boolean =>
    typeof (value as PromiseLike<unknown> | null)?.then === 'function'

// Runs the callback in a transaction. The callback must be synchronous:
// awaiting inside would let other IPC calls into the open transaction.
export const withTransaction = <T>(
    fn: () => T extends PromiseLike<unknown> ? never : T
): T => {
    const db = getDb()
    if (db.isTransaction) {
        throw new Error('Transactions cannot be nested.')
    }
    db.exec('BEGIN')
    try {
        const result = fn()
        if (isThenable(result)) {
            throw new Error('Transaction callback must be synchronous.')
        }
        db.exec('COMMIT')
        return result
    } catch (err) {
        // SQLite may have already rolled back by itself, e.g. on a full disk.
        if (db.isTransaction) db.exec('ROLLBACK')
        throw err
    }
}
