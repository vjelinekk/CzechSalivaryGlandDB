import { FormType } from '../../src/backend/constants'
import { setEncryptionKey } from '../../src/backend/utils/encryption'
import {
    getActiveMLModel,
    getAllMLModels,
    getMLModelById,
    getMLPrediction,
    saveMLModel,
    saveMLPrediction,
    setActiveMLModel,
} from '../../src/backend/repositories/mlRepository'
import { savePatient } from '../../src/backend/services/patientService'
import { MLModelEntity } from '../../src/backend/db-entities/MLModelEntity'
import { MLPredictionEntity } from '../../src/backend/db-entities/MLPredictionEntity'
import { dumpContents } from './helpers/sqliteInspector'
import { closeTempDb, openTempDb } from './helpers/tempDb'

let dbPath: string

beforeAll(() => setEncryptionKey(''))

beforeEach(async () => {
    dbPath = await openTempDb()
})

afterEach(async () => {
    await closeTempDb(dbPath)
})

const model = (
    modelType: MLModelEntity['model_type'],
    algorithm: MLModelEntity['algorithm']
) => ({
    model_path: `C:\\synthetic\\${modelType}_${algorithm}.pkl`,
    model_type: modelType,
    algorithm,
    c_index: 0.71,
    bootstrap_c_index: 0.69,
    bootstrap_c_index_std: 0.02,
    n_samples: 120,
    n_events: 45,
    training_date: '2026-01-15T10:00:00.000Z',
    feature_names: '["age","gender"]',
})

const activeModelIds = async () =>
    (await getAllMLModels())
        .filter((saved) => saved.is_active === 1)
        .map((saved) => saved.id)
        .sort((a, b) => a - b)

describe('ML models', () => {
    test('saves a model as inactive and not bundled', async () => {
        const input = model('overall_survival', 'rsf')

        const id = await saveMLModel(input)

        expect(typeof id).toBe('number')
        expect(await getMLModelById(id)).toEqual({
            id,
            ...input,
            is_active: 0,
            is_bundled: 0,
        })
    })

    test('activating a model deactivates the others of the same type and algorithm', async () => {
        const first = await saveMLModel(model('overall_survival', 'rsf'))
        const second = await saveMLModel(model('overall_survival', 'rsf'))
        const coxph = await saveMLModel(model('overall_survival', 'coxph'))
        const recurrence = await saveMLModel(model('recurrence', 'rsf'))
        await setActiveMLModel(first)
        await setActiveMLModel(coxph)
        await setActiveMLModel(recurrence)

        await setActiveMLModel(second)

        expect(await activeModelIds()).toEqual([second, coxph, recurrence])
        expect(await getActiveMLModel('overall_survival', 'rsf')).toEqual(
            expect.objectContaining({ id: second, is_active: 1 })
        )
        expect(await getMLModelById(first)).toEqual(
            expect.objectContaining({ is_active: 0 })
        )
    })

    test('activating the active model again keeps it active', async () => {
        const id = await saveMLModel(model('recurrence', 'coxph'))
        await setActiveMLModel(id)

        await setActiveMLModel(id)

        expect(await activeModelIds()).toEqual([id])
    })

    test('has no active model of a type and algorithm until one is activated', async () => {
        await saveMLModel(model('recurrence', 'rsf'))

        expect(await getActiveMLModel('recurrence', 'rsf')).toBeUndefined()
    })

    test('rejects an unknown model id and changes nothing', async () => {
        const id = await saveMLModel(model('overall_survival', 'rsf'))
        await saveMLModel(model('overall_survival', 'rsf'))
        await setActiveMLModel(id)
        const before = dumpContents(dbPath).ml_model

        await expect(setActiveMLModel(999)).rejects.toThrow('Model not found')

        expect(dumpContents(dbPath).ml_model).toEqual(before)
    })
})

describe('ML predictions', () => {
    let patientId: number
    let rsfModel: number
    let coxphModel: number

    const prediction = (
        values: Partial<MLPredictionEntity>
    ): Omit<MLPredictionEntity, 'id'> => ({
        id_patient: patientId,
        id_model: rsfModel,
        model_type: 'overall_survival',
        algorithm: 'rsf',
        risk_score: 0.42,
        result_json: '{"risk_score":0.42}',
        calculation_date: '2026-02-01T08:00:00.000Z',
        ...values,
    })

    beforeEach(async () => {
        patientId = await savePatient({ form_type: FormType.parotidMalignant })
        rsfModel = await saveMLModel(model('overall_survival', 'rsf'))
        coxphModel = await saveMLModel(model('overall_survival', 'coxph'))
    })

    test('saves and loads a prediction', async () => {
        const input = prediction({})

        const id = await saveMLPrediction(input)

        expect(typeof id).toBe('number')
        expect(
            await getMLPrediction(patientId, 'overall_survival', 'rsf')
        ).toEqual({ id, ...input })
    })

    test('replaces the prediction of the same patient, type and algorithm', async () => {
        await saveMLPrediction(prediction({}))
        const newer = prediction({
            risk_score: 0.77,
            result_json: '{"risk_score":0.77}',
            calculation_date: '2026-03-01T08:00:00.000Z',
        })

        const id = await saveMLPrediction(newer)

        expect(dumpContents(dbPath).ml_prediction).toEqual([{ id, ...newer }])
    })

    test('keeps one prediction per patient, type and algorithm', async () => {
        const otherPatient = await savePatient({
            form_type: FormType.parotidBenign,
        })
        const saved = [
            prediction({}),
            prediction({ id_model: coxphModel, algorithm: 'coxph' }),
            prediction({ model_type: 'recurrence' }),
            prediction({ id_patient: otherPatient }),
            prediction({ risk_score: 0.5 }),
            prediction({ model_type: 'recurrence', risk_score: 0.6 }),
        ]
        for (const input of saved) {
            await saveMLPrediction(input)
        }

        const rows = dumpContents(dbPath).ml_prediction.map(
            ({ id_patient, model_type, algorithm, risk_score }) => ({
                id_patient,
                model_type,
                algorithm,
                risk_score,
            })
        )

        expect(rows).toHaveLength(4)
        expect(rows).toEqual(
            expect.arrayContaining([
                {
                    id_patient: patientId,
                    model_type: 'overall_survival',
                    algorithm: 'rsf',
                    risk_score: 0.5,
                },
                {
                    id_patient: patientId,
                    model_type: 'overall_survival',
                    algorithm: 'coxph',
                    risk_score: 0.42,
                },
                {
                    id_patient: patientId,
                    model_type: 'recurrence',
                    algorithm: 'rsf',
                    risk_score: 0.6,
                },
                {
                    id_patient: otherPatient,
                    model_type: 'overall_survival',
                    algorithm: 'rsf',
                    risk_score: 0.42,
                },
            ])
        )
    })

    test('has no prediction before one is saved', async () => {
        expect(
            await getMLPrediction(patientId, 'overall_survival', 'rsf')
        ).toBeUndefined()
    })
})
