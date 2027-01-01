const path = require('path');
const { globSync } = require('glob');
const fs = require('fs');

const rootPath = path.join(__dirname, '..');
const srcPath = path.join(rootPath, 'src');
const testSupportPath = path.join(rootPath, 'tests/support');
const outPath = path.join(rootPath, 'tests/support/dist');

const indexContents = fs.readFileSync(path.join(testSupportPath, 'index.ts'), { flag: 'r', encoding: 'utf8' });

// Keep spec imports deterministic across filesystems and operating systems.
const files = globSync('**/*.spec.ts', { cwd: srcPath, posix: true }).sort();
const relativePath = path.relative(outPath, srcPath);
const imports = files.map(file => `import '${relativePath}/${file.replace(/\.ts$/, '')}';`).join('\n');
const newContents = `${indexContents}\n${imports}`;

// Karma bundles a single entry point with the shared setup before all specs.
fs.mkdirSync(outPath, { recursive: true });
fs.writeFileSync(`${outPath}/index.ts`, newContents);
