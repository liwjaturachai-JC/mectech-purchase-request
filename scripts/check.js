// Syntax check for the Apps Script sources (run: npm run check)
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const src = path.join(__dirname, '..', 'src');
new vm.Script(fs.readFileSync(path.join(src, 'Code.gs'), 'utf8'), { filename: 'Code.gs' });
const html = fs.readFileSync(path.join(src, 'Index.html'), 'utf8');
const js = html.match(/<script>([\s\S]*?)<\/script>/)[1];
new vm.Script(js, { filename: 'Index.html <script>' });
JSON.parse(fs.readFileSync(path.join(src, 'appsscript.json'), 'utf8'));
console.log('OK: Code.gs, Index.html script, appsscript.json');
