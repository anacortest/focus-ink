import js from '@eslint/js';

export default [
    {
        files: ['extension/**/*.js', 'tests/**/*.js', 'eslint.config.mjs'],
        languageOptions: {ecmaVersion: 2023, sourceType: 'module'},
        rules: {
            ...js.configs.recommended.rules,
            'eqeqeq': 'error',
            'no-var': 'error',
            'prefer-const': 'error',
            'no-duplicate-imports': 'error',
        },
    },
    {
        files: ['extension/**/*.js'],
        ignores: ['extension/prefs.js'],
        languageOptions: {globals: {global: 'readonly', console: 'readonly'}},
        rules: {
            'no-restricted-imports': ['error', {patterns: [
                {group: ['gi://Gtk*', 'gi://Gdk*', 'gi://Adw*'],
                    message: 'Keep GTK and libadwaita in the preferences process.'},
            ]}],
        },
    },
    {
        files: ['extension/prefs.js'],
        rules: {
            'no-restricted-imports': ['error', {patterns: [
                {group: ['gi://Clutter*', 'gi://Meta*', 'gi://Shell*', 'gi://St', 'gi://St?*'],
                    message: 'Keep compositor imports in the Shell process.'},
            ]}],
        },
    },
    {files: ['tests/**/*.js'], languageOptions: {globals: {print: 'readonly'}}},
];
