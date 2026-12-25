import test from 'node:test';
import assert from 'node:assert/strict';
import { runAll, sample } from './harness.mjs';

const subs = sample('submissions.json');
const out = runAll('validate-entry.js', subs.map((s) => ({ body: s.body })));
const byLabel = Object.fromEntries(subs.map((s, i) => [s.label, out[i].json]));

test('one output item per input, paired to its input', () => {
  assert.equal(out.length, subs.length);
  out.forEach((o, i) => assert.deepEqual(o.pairedItem, { item: i }));
});

test('good entries pass, are trimmed and the email is lowercased', () => {
  const r = byLabel['good sales lead'];
  assert.equal(r.valid, true);
  assert.equal(r.reason, '');
  assert.equal(r.entry.email, 'sara.benali@example.com');
  assert.equal(r.entry_id, '101-1');
  assert.ok(r.ai_request);
});

test('bad entries are flagged with a readable reason and get no AI request', () => {
  const cases = {
    'missing email': 'email is missing',
    'invalid email': 'email is not a valid address',
    'blank name and short message': 'name is missing; message is too short',
    'name sent as an object': 'name is not text',
    'empty body': 'body is not a JSON object',
  };
  for (const [label, reason] of Object.entries(cases)) {
    const r = byLabel[label];
    assert.equal(r.valid, false, label);
    assert.equal(r.reason, reason, label);
    assert.equal(r.ai_request, null, label);
    assert.equal(r.entry, null, label);
  }
});

test('an id sent by the form is kept as the entry id', () => {
  const [r] = runAll('validate-entry.js', [{ body: { id: 'form-77', name: 'A', email: 'a@example.com', message: 'Hello there' } }]);
  assert.equal(r.json.entry_id, 'form-77');
});

test('a very long message is rejected and the raw copy is capped', () => {
  const [r] = runAll('validate-entry.js', [{ body: { name: 'A', email: 'a@example.com', message: 'x'.repeat(6000) } }]);
  assert.equal(r.json.valid, false);
  assert.match(r.json.reason, /longer than 5000/);
  assert.ok(r.json.raw.length <= 2001);
});

test('the AI request asks for fixed fields and keeps the form data out of the instructions', () => {
  const req = byLabel['good sales lead'].ai_request;
  assert.equal(req.model, 'claude-opus-5-6');
  assert.equal(req.output_config.format.type, 'json_schema');
  const schema = req.output_config.format.schema;
  assert.deepEqual(schema.required, ['category', 'priority', 'summary', 'language']);
  assert.equal(schema.additionalProperties, false);
  assert.ok(schema.properties.category.enum.includes('sales_lead'));
  assert.ok(!req.system.includes('Sara'));
  assert.match(req.messages[0].content, /Sara Benali/);
  assert.ok(!req.messages[0].content.includes('example.com'), 'email is not sent to the AI');
});

test('email check rejects broken domains and forgives a trailing full stop', () => {
  const run = (email) => runAll('validate-entry.js', [{ body: { name: 'Sara', email, message: 'Need a quote for boxes' } }])[0].json;
  for (const bad of ['sara@example..com', 'sara@.example.com', 'sara.@example.com', 'sara@example-.com']) {
    assert.equal(run(bad).valid, false, bad);
  }
  const ok = run('Sara@Example.com.');
  assert.equal(ok.valid, true);
  assert.equal(ok.entry.email, 'sara@example.com');
});

test('field names are matched without regard to case or stray spaces', () => {
  const [r] = runAll('validate-entry.js', [
    { body: { Name: 'Sara', 'Email ': 'sara@example.com', MESSAGE: 'Need a quote for boxes', ID: 'f-9' } },
  ]);
  assert.equal(r.json.valid, true, r.json.reason);
  assert.deepEqual(r.json.entry, { name: 'Sara', email: 'sara@example.com', message: 'Need a quote for boxes' });
  assert.equal(r.json.entry_id, 'f-9');
});

test('message length counts characters, so emoji are not counted twice', () => {
  const run = (message) => runAll('validate-entry.js', [{ body: { name: 'Sara', email: 'sara@example.com', message } }])[0].json;
  assert.equal(run('🙂🙂').reason, 'message is too short');
  assert.equal(run('😀'.repeat(5000)).valid, true);
  assert.match(run('😀'.repeat(5001)).reason, /longer than 5000/);
});
