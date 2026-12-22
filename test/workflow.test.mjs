import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { nodeCode } from './harness.mjs';

const path = new URL('../workflow/ai-intake-to-sheets.json', import.meta.url);
const wf = JSON.parse(readFileSync(path, 'utf8'));
const byName = Object.fromEntries(wf.nodes.map((n) => [n.name, n]));

test('workflow file is up to date with nodes/*.js', () => {
  const before = readFileSync(path, 'utf8');
  execFileSync(process.execPath, [new URL('../scripts/build-workflow.mjs', import.meta.url).pathname]);
  assert.equal(readFileSync(path, 'utf8'), before, 'run: node scripts/build-workflow.mjs');
});

test('every Code node runs the script from nodes/', () => {
  const files = { 'Validate entry': 'validate-entry.js', 'Check AI output': 'check-ai-output.js', 'AI call failed': 'ai-call-failed.js', 'Leads row': 'leads-row.js', 'Review row': 'review-row.js' };
  for (const [name, file] of Object.entries(files)) assert.equal(byName[name].parameters.jsCode, nodeCode(file), name);
});

test('connections point at real nodes and every node is reachable from the webhook', () => {
  const seen = new Set(['Webhook']);
  const queue = ['Webhook'];
  while (queue.length) {
    const from = queue.shift();
    for (const out of wf.connections[from]?.main ?? []) {
      for (const c of out) {
        assert.ok(byName[c.node], `missing node ${c.node}`);
        if (!seen.has(c.node)) { seen.add(c.node); queue.push(c.node); }
      }
    }
  }
  const expected = wf.nodes.filter((n) => n.type !== 'n8n-nodes-base.stickyNote').map((n) => n.name);
  assert.deepEqual([...seen].sort(), expected.sort());
});

test('every failure path ends in the Needs review tab', () => {
  const into = (target) => Object.entries(wf.connections).filter(([, v]) => v.main.some((o) => o.some((c) => c.node === target))).map(([k]) => k).sort();
  assert.deepEqual(into('Review row'), ['AI call failed', 'AI output OK?', 'Valid?']);
  assert.equal(wf.connections['Valid?'].main[1][0].node, 'Review row');
  assert.equal(wf.connections['AI output OK?'].main[1][0].node, 'Review row');
  assert.equal(wf.connections['AI classify (Claude)'].main[1][0].node, 'AI call failed');
  assert.equal(byName['AI classify (Claude)'].onError, 'continueErrorOutput');
});

test('no secrets or real sheet ids in the workflow', () => {
  const text = JSON.stringify(wf);
  assert.ok(!/sk-ant-/.test(text));
  assert.ok(!('credentials' in byName['AI classify (Claude)']));
  for (const n of ['Append to Leads', 'Append to Needs review']) assert.equal(byName[n].parameters.documentId.value, 'PASTE_YOUR_GOOGLE_SHEET_URL_HERE');
});
