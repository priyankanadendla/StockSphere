'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const productionRoots = ['backend/src', 'frontend/src'];
const extensions = new Set(['.js', '.cjs', '.mjs', '.ts', '.tsx', '.css', '.sql']);
const excluded = new Set(['node_modules', 'dist', 'coverage', '.git']);
const sourceFiles = [];
const testFiles = [];
function walk(relative, target) {
  const absolute = path.join(root, relative);
  if (!fs.existsSync(absolute)) return;
  for (const entry of fs.readdirSync(absolute, { withFileTypes: true })) {
    if (excluded.has(entry.name)) continue;
    const child = path.join(relative, entry.name);
    if (entry.isDirectory()) walk(child, target);
    else if (entry.isFile() && extensions.has(path.extname(entry.name))) target.push(child);
  }
}
productionRoots.forEach(item => walk(item, sourceFiles));
walk('backend/test', testFiles);
walk('test', testFiles);
const countLines = file => fs.readFileSync(path.join(root, file), 'utf8').split(/\r?\n/).filter(line => line.trim()).length;
const productionLoc = sourceFiles.reduce((sum, file) => sum + countLines(file), 0);
const testLoc = testFiles.reduce((sum, file) => sum + countLines(file), 0);
const backendFiles = sourceFiles.filter(file => file.startsWith('backend/src/'));
const frontendFiles = sourceFiles.filter(file => file.startsWith('frontend/src/'));
const migrationFiles = sourceFiles.filter(file => file.startsWith('backend/src/db/migrations/'));
const hasCi = fs.existsSync(path.join(root, '.github/workflows/ci.yml'));
const readme = path.join(root, 'README.md');
const hasDocs = fs.existsSync(readme) && fs.readFileSync(readme, 'utf8').length >= 2000;
const hasSecurity = ['backend/src/middleware/security.js','backend/src/middleware/auth.js'].every(file => fs.existsSync(path.join(root,file)));
const hasTests = testFiles.length >= 20 && testLoc >= 1000;
const checks = [
  { name: 'Production source LOC (backend + frontend + SQL migrations)', points: 2, pass: productionLoc >= 5000 },
  { name: 'Automated test suite present (20+ test files and 1,000+ test LOC)', points: 2, pass: hasTests },
  { name: 'Frontend TypeScript production source present', points: 1, pass: frontendFiles.some(file => /\.tsx?$/.test(file)) },
  { name: 'Backend services and database migrations present', points: 1, pass: backendFiles.some(file => file.includes('/services/')) && migrationFiles.length >= 10 },
  { name: 'CI workflow configured', points: 1, pass: hasCi },
  { name: 'Authentication and security middleware present', points: 1, pass: hasSecurity },
  { name: 'Project documentation available', points: 1, pass: hasDocs },
  { name: 'Production and test source are separated', points: 1, pass: sourceFiles.every(file => !file.includes('/test/')) }
];
const score = checks.reduce((sum, check) => sum + (check.pass ? check.points : 0), 0);
console.log('StockSphere quality assessment');
console.log('Production LOC:', productionLoc);
console.log('  Backend source files:', backendFiles.length);
console.log('  Frontend source files:', frontendFiles.length);
console.log('  SQL migration files:', migrationFiles.length);
console.log('Test LOC:', testLoc, '(' + testFiles.length + ' files)');
for (const check of checks) console.log((check.pass ? '[PASS] ' : '[FAIL] ') + check.name + ' (' + (check.pass ? check.points : 0) + '/' + check.points + ')');
console.log('Quality rating:', score + '/10');
if (productionLoc < 5000 || score < 6) process.exitCode = 1;
