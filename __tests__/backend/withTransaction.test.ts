import {
    runInsert,
    runQueryAll,
    withTransaction,
} from '../../src/backend/repositories/dbHelpers'
import { dumpContents } from './helpers/sqliteInspector'
import { closeTempDb, openTempDb } from './helpers/tempDb'

let dbPath: string

beforeEach(async () => {
    dbPath = await openTempDb()
})

afterEach(async () => {
    await closeTempDb(dbPath)
})

const addStudy = (name: string) =>
    runInsert('study', { study_name: name, study_type: 4 })

// Read through another connection, so only committed rows are visible.
const committedStudies = () =>
    dumpContents(dbPath).study.map((study) => study.study_name)

test('commits the writes and returns the result of the callback', () => {
    const ids = withTransaction(() => {
        const result = [addStudy('First'), addStudy('Second')]
        expect(committedStudies()).toEqual([])
        return result
    })

    expect(ids).toEqual([1, 2])
    expect(committedStudies()).toEqual(['First', 'Second'])
})

test('rolls back and rethrows the error of the callback', () => {
    const error = new Error('Synthetic failure')

    expect(() =>
        withTransaction(() => {
            addStudy('Lost')
            throw error
        })
    ).toThrow(error)

    expect(runQueryAll('SELECT * FROM study')).toEqual([])
    withTransaction(() => addStudy('Next'))
    expect(committedStudies()).toEqual(['Next'])
})

test('rolls back when the commit fails', () => {
    expect(() =>
        withTransaction(() => {
            runQueryAll('PRAGMA defer_foreign_keys = ON')
            runInsert('is_in_study', { id_study: 99, id_patient: 99 })
        })
    ).toThrow('FOREIGN KEY constraint failed')

    withTransaction(() => addStudy('Next'))
    expect(committedStudies()).toEqual(['Next'])
    expect(dumpContents(dbPath).is_in_study).toEqual([])
})

test('rejects an async callback and rolls back its writes', () => {
    const asyncCallback = async () => {
        addStudy('Lost')
    }

    expect(() =>
        // @ts-expect-error The type does not allow a callback returning a promise.
        withTransaction(asyncCallback)
    ).toThrow('Transaction callback must be synchronous.')

    expect(runQueryAll('SELECT * FROM study')).toEqual([])
})

test('rejects a nested transaction and rolls back the outer one', () => {
    expect(() =>
        withTransaction(() => {
            addStudy('Outer')
            withTransaction(() => addStudy('Inner'))
        })
    ).toThrow('Transactions cannot be nested.')

    expect(runQueryAll('SELECT * FROM study')).toEqual([])
})
