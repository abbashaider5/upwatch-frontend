import globals from 'globals';
export default [
  { ignores: ['**/dist/**'] },
  { files: ['**/*.{js,jsx}'], languageOptions: { globals: { ...globals.node, ...globals.browser, ...globals.serviceworker }, parserOptions: { ecmaFeatures: { jsx: true } } }, rules: { 'no-undef': 'error', 'no-unreachable': 'error', 'no-dupe-keys': 'error' } },
];