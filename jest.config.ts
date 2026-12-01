import { Config } from 'jest'

const backendTests = '<rootDir>/__tests__/backend/'
const fixtures = '<rootDir>/__tests__/fixtures/'

const config: Config = {
    verbose: true,
    collectCoverageFrom: [
        'src/frontend/components/**/*.{ts,tsx}',
        'src/backend/**/*.ts',
    ],
    projects: [
        {
            displayName: 'frontend',
            testEnvironment: 'jsdom',
            testPathIgnorePatterns: ['/node_modules/', backendTests, fixtures],
            setupFilesAfterEnv: ['<rootDir>/setupTests.ts'],
            moduleNameMapper: {
                '\\.(css|less|scss|sass)$': 'identity-obj-proxy',
                '@react-pdf/renderer':
                    '<rootDir>/__mocks__/@react-pdf/renderer.js',
            },
            transformIgnorePatterns: [
                'node_modules/(?!(@react-pdf/renderer|@react-pdf/primitives)/)',
            ],
        },
        {
            displayName: 'backend',
            testEnvironment: 'node',
            testMatch: [`${backendTests}**/*.test.ts`],
        },
    ],
}

export default config
