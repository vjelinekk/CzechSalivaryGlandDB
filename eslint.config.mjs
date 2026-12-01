import js from '@eslint/js'
import { defineConfig } from 'eslint/config'
import prettier from 'eslint-config-prettier/flat'
import importX from 'eslint-plugin-import-x'
import globals from 'globals'
import tseslint from 'typescript-eslint'

const tsExtensions = ['.ts', '.cts', '.mts', '.tsx']
const resolvableExtensions = [...tsExtensions, '.js', '.jsx']

export default defineConfig([
    {
        ignores: [
            '**/*.js',
            '**/*.mjs',
            '**/*.cjs',
            'out/',
            '.webpack/',
            'coverage/',
            'python-ml-engine/',
            'models-validation/',
        ],
    },
    {
        files: ['**/*.{ts,tsx,mts,cts}'],
        extends: [
            js.configs.recommended,
            tseslint.configs.eslintRecommended,
            tseslint.configs.recommended,
            importX.flatConfigs.recommended,
            importX.flatConfigs.electron,
            prettier,
        ],
        linterOptions: { reportUnusedDisableDirectives: 'off' },
        languageOptions: {
            ecmaVersion: 2018,
            sourceType: 'module',
            globals: {
                ...globals.browser,
                ...globals.node,
                ...globals.jest,
            },
        },
        // Settings of eslint-plugin-import's "typescript" preset. The import-x
        // preset is not used because it switches to the TypeScript resolver.
        settings: {
            'import-x/extensions': resolvableExtensions,
            'import-x/external-module-folders': [
                'node_modules',
                'node_modules/@types',
            ],
            'import-x/parsers': {
                '@typescript-eslint/parser': tsExtensions,
            },
            'import-x/resolver': {
                node: { extensions: resolvableExtensions },
            },
        },
        rules: {
            'import-x/named': 'off',

            // Keep the rule set of eslint:recommended from ESLint 8.57.
            // Added to "recommended" in ESLint 9 and 10.
            'no-constant-binary-expression': 'off',
            'no-empty-static-block': 'off',
            'no-unused-private-class-members': 'off',
            'no-unassigned-vars': 'off',
            'no-useless-assignment': 'off',
            'preserve-caught-error': 'off',
            // Removed from "recommended" in ESLint 9.
            'no-inner-declarations': [
                'error',
                'functions',
                { blockScopedFunctions: 'disallow' },
            ],
            // Default options changed in ESLint 9 and 10.
            'no-constant-condition': ['error', { checkLoops: true }],
            'no-shadow-restricted-names': [
                'error',
                { reportGlobalThis: false },
            ],

            // Keep the rule set of typescript-eslint v5 "recommended" after the v8 upgrade.
            // ban-types and no-empty-interface are covered by their v8 "recommended"
            // replacements (no-empty-object-type, no-unsafe-function-type,
            // no-wrapper-object-types); no-loss-of-precision by the core rule.
            // v8 raised these from "warn" to "error" and changed caughtErrors default to "all".
            '@typescript-eslint/no-explicit-any': 'warn',
            '@typescript-eslint/no-unused-vars': [
                'warn',
                { caughtErrors: 'none' },
            ],
            // v8 moved these out of "recommended" (to "stylistic" / "strict").
            '@typescript-eslint/adjacent-overload-signatures': 'error',
            '@typescript-eslint/no-empty-function': 'error',
            '@typescript-eslint/no-inferrable-types': 'error',
            '@typescript-eslint/no-non-null-assertion': 'warn',
            // v8 replaced no-var-requires with the stricter no-require-imports.
            '@typescript-eslint/no-var-requires': 'error',
            '@typescript-eslint/no-require-imports': 'off',
            // Added to "recommended" in v8.
            '@typescript-eslint/no-unused-expressions': 'off',
            '@typescript-eslint/no-duplicate-enum-values': 'off',
            '@typescript-eslint/no-unsafe-declaration-merging': 'off',

            // Core rules whose state v8 "eslint-recommended" flipped for TS files.
            'no-class-assign': 'error',
            'no-with': 'error',
            'valid-typeof': 'off',
        },
    },
])
