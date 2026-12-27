const { fixupPluginRules } = require('@eslint/compat');
const js = require('@eslint/js');
const { defineConfig } = require('eslint/config');
const prettierRecommended = require('eslint-plugin-prettier/recommended');
const sortImports = require('eslint-plugin-sort-imports-es6-autofix');
const globals = require('globals');
const tseslint = require('typescript-eslint');

module.exports = defineConfig(
    { ignores: ['injector.js', 'context', 'dist', '.babelrc.js'] },
    js.configs.recommended,
    prettierRecommended,
    tseslint.configs.recommended,
    {
        // the plugin still uses the rule API that ESLint 10 removed
        plugins: { 'sort-imports-es6-autofix': fixupPluginRules(sortImports) },
        languageOptions: { globals: globals.browser },
        rules: {
            'sort-imports-es6-autofix/sort-imports-es6': [
                'error',
                {
                    ignoreCase: true,
                    memberSyntaxSortOrder: ['none', 'all', 'single', 'multiple'],
                },
            ],
            '@typescript-eslint/ban-ts-comment': 'off',
            '@typescript-eslint/member-ordering': 'error',
            '@typescript-eslint/no-this-alias': 'off',
            '@typescript-eslint/no-explicit-any': 'off',
            '@typescript-eslint/no-unsafe-function-type': 'off',
            '@typescript-eslint/no-unused-vars': ['error', { caughtErrors: 'none' }],
            'no-console': 'error',
            'no-prototype-builtins': 'off',
            'prefer-rest-params': 'off',
        },
    },
    {
        files: ['**/*.{js,cjs}'],
        languageOptions: { globals: globals.node },
        rules: { '@typescript-eslint/no-require-imports': 'off' },
    },
);
