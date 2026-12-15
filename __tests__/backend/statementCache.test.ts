import {
    getStudies,
    insertStudy,
} from '../../src/backend/repositories/studyRepository'
import { StudyTypeEnum } from '../../src/ipc/dtos/enums/StudyTypeEnum'
import { closeTempDb, openTempDb } from './helpers/tempDb'

const addStudy = (name: string) =>
    insertStudy({ nazev_studie: name, typ_studie: StudyTypeEnum.special })

const studyNames = async () =>
    (await getStudies()).map((study) => study.nazev_studie)

test('queries the database opened last, not the one closed before', async () => {
    const firstDb = await openTempDb()
    await addStudy('First database')
    expect(await studyNames()).toEqual(['First database'])
    await closeTempDb(firstDb)

    const secondDb = await openTempDb()
    try {
        await addStudy('Second database')
        expect(await studyNames()).toEqual(['Second database'])
    } finally {
        await closeTempDb(secondDb)
    }
})
