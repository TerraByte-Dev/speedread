/* web-ext configuration. Keeps dev/test files out of the lint scope and the
 * packaged artifact (only the actual extension ships). */
module.exports = {
  sourceDir: '.',
  ignoreFiles: [
    'tests',
    'scripts',
    'dist',
    'node_modules',
    'package.json',
    'package-lock.json',
    'web-ext-config.cjs',
    'README.md',
    'CLAUDE.md',
    'AGENTS.md',
    'docs',
    '.gitignore',
    '.gitattributes',
    'web-ext-artifacts',
  ],
};
