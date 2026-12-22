// node test/deal-currency.test.mjs — a deal is still created when HubSpot refuses its currency.
import assert from 'node:assert/strict';
process.env.HUBSPOT_TOKEN = 'x';
const HS = await import('../netlify/functions/_lib/hubspot.mjs');
const sent = [];
const res = (b, status = 200) => ({ ok: status < 300, status, json: async () => b });
let refuse = (p) => p.deal_currency_code === 'AUD';
HS.__setFetch(async (_u, o) => { const p = JSON.parse(o.body).properties; sent.push(p); return refuse(p) ? res({ message: 'AUD is not a valid currency' }, 400) : res({ id: 7 }); });
assert.equal(await HS.createDeal({ dealname: 'A', amount: '1', deal_currency_code: 'NZD' }), '7');
assert.equal(sent.length, 1); assert.equal(sent[0].deal_currency_code, 'NZD');
assert.equal(await HS.createDeal({ dealname: 'A', amount: '1', deal_currency_code: 'AUD' }), '7');
assert.equal(sent.length, 3); assert.deepEqual(sent[2], { dealname: 'A', amount: '1' });
refuse = () => true;
await assert.rejects(HS.createDeal({ dealname: 'A' }), /400/);
console.log('deal currency: passed');
