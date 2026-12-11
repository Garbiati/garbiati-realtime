import tsParser from '@typescript-eslint/parser';

export default [
  { ignores: ['app/public/client.js', 'test-results/**', '.local/**'] },
  {
    files: ['**/*.ts', '**/*.mjs'],
    languageOptions: { ecmaVersion: 'latest' },
    rules: {
      'no-debugger': 'error',
      'no-unreachable': 'error',
      'no-duplicate-case': 'error',
      'no-constant-binary-expression': 'error',
      'no-unsafe-finally': 'error',
      'prefer-const': 'error'
    }
  },
  {
    files: ['**/*.ts'],
    languageOptions: { parser: tsParser }
  }
];
