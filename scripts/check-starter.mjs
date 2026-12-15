import {readFileSync, existsSync} from 'node:fs';
import assert from 'node:assert/strict';
const p=JSON.parse(readFileSync('package.json','utf8'));
const c=JSON.parse(readFileSync('wrangler.jsonc','utf8'));
assert.equal(c.vars.WRITES_ENABLED,'false');
assert.equal(c.d1_databases[0].binding,'DB');
for(const f of ['src/index.ts','client/main.tsx','public/index.html','AGENTS.md','wiki/WIKI-RULES.md','sql/books.sample.json']) assert.ok(existsSync(f),f);
for(const s of ['generate-types','typecheck','build','dev','test:unit','test:ui','test:integration']) assert.ok(p.scripts[s],s);
console.log('Starter structure and default write guard configuration checked. No runtime tests implied.');
