// Posts each case to the n8n webhook, then reads what the mock Sheets received
// and checks every case landed in the tab it should.
import { readFileSync } from 'node:fs';

const [webhook, mock, casesFile] = process.argv.slice(2);
const cases = JSON.parse(readFileSync(casesFile, 'utf8'));
const lines = [];
let failures = 0;

for (const c of cases) {
  const res = await fetch(webhook, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(c.body) });
  c.response = { status: res.status, body: await res.json() };
}
// The Sheets appends happen after the webhook has answered, so give the runs a moment.
let rec;
for (let i = 0; i < 30; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  rec = await (await fetch(`${mock}/recorded`)).json();
  const total = Object.values(rec.sheets).reduce((n, rows) => n + rows.length, 0);
  if (total >= cases.length + 1) break;
}
const leads = rec.sheets['Leads'] ?? [];
const review = rec.sheets['Needs review'] ?? [];

for (const c of cases) {
  const id = c.response.body.entry_id;
  const inLeads = leads.find((r) => r['Entry ID'] === id);
  const inReview = review.find((r) => r['Entry ID'] === id);
  const tab = inLeads ? 'Leads' : inReview ? 'Needs review' : 'nowhere';
  const ok = tab === c.expect && !(inLeads && inReview);
  if (!ok) failures++;
  const detail = inLeads ? `${inLeads.Category}, ${inLeads.Priority}` : inReview ? `${inReview.Stage}: ${inReview.Reason}` : '';
  lines.push(`| ${ok ? 'PASS' : 'FAIL'} | ${c.label} | ${c.response.status} accepted=${c.response.body.accepted} | ${tab} | ${detail} |`);
}

const downTries = rec.ai_requests.filter((r) => r.content.includes('MOCK_AI_DOWN')).length;
const aiCalls = rec.ai_requests.length;
const invalidSentToAi = rec.ai_requests.some((r) => /No Email|Bad Email/.test(r.content));
const first = rec.ai_requests[0] ?? {};

console.log('| Result | Case | Webhook reply | Tab | Details |');
console.log('|---|---|---|---|---|');
for (const l of lines) console.log(l);
console.log('');
console.log(`AI calls made: ${aiCalls} (outage case tried ${downTries} times)`);
console.log(`Invalid entries sent to the AI: ${invalidSentToAi ? 'yes' : 'no'}`);
console.log(`AI request: model=${first.model}, format=${first.output_config?.format?.type}, effort=${first.output_config?.effort}, beta header=${first.headers?.['anthropic-beta']}`);
console.log(`Rows written: Leads ${leads.length}, Needs review ${review.length} (includes the start-up probe)`);
if (downTries !== 3) { failures++; console.log('FAIL: expected 3 tries for the outage case'); }
if (invalidSentToAi) failures++;
console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
