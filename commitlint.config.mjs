/** @type {import('@commitlint/types').UserConfig} */
export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'type-enum': [
      2,
      'always',
      ['feat', 'fix', 'test', 'refactor', 'docs', 'chore', 'ci', 'build', 'perf'],
    ],
    'scope-enum': [
      2,
      'always',
      ['locations', 'weather', 'shared', 'config', 'db', 'api', 'ci', 'deps', 'docs'],
    ],
    'header-max-length': [2, 'always', 72],
  },
};
