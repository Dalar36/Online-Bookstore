import {expect, it} from 'vitest';
const base = process.env.TEST_BASE_URL;
if (!base) throw new Error('Run npm run test:integration (isolated local Worker).');
it('executes SELECT 1 through the real local Worker and D1', async () => {
  const r = await fetch(`${base}/api/health`);
  expect(r.status).toBe(200); expect(await r.json()).toEqual({status:'ok',d1:1});
});
it('serves real static assets and JSON API 404', async () => {
  const page = await fetch(`${base}/`); expect(page.status).toBe(200); expect(await page.text()).toContain('id="root"');
  expect((await fetch(`${base}/assets/app.js`)).status).toBe(200);
  const missing = await fetch(`${base}/api/does-not-exist`);
  expect(missing.status).toBe(404); expect(await missing.json()).toMatchObject({error:{code:'NOT_FOUND'}});
});
it('rejects writes by default without business tables', async () => {
  const r = await fetch(`${base}/api/orders`, {method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
  expect(r.status).toBe(403); expect(await r.json()).toMatchObject({error:{code:'WRITES_DISABLED'}});
});
