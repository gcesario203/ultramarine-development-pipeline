// No package: the rules are named here, and the CI brings the tool.
const names = ['console', 'process', 'fetch', 'URL', 'URLSearchParams', 'AbortSignal', 'setTimeout', 'setInterval', 'clearInterval', 'crypto', 'performance'];
export default [{
  languageOptions: { ecmaVersion: 2025, sourceType: 'module', globals: Object.fromEntries(names.map((name) => [name, 'readonly'])) },
  rules: { 'no-undef': 'error', 'no-unused-vars': 'error', 'no-unreachable': 'error', eqeqeq: 'error', 'prefer-const': 'error', 'no-fallthrough': 'error', complexity: ['error', 12] },
}];
