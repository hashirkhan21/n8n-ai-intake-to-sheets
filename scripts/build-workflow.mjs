// Builds workflow/ai-intake-to-sheets.json from the Code node scripts in nodes/.
// Run: node scripts/build-workflow.mjs   (the test suite checks the file is up to date)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const code = (name) => readFileSync(join(root, 'nodes', name), 'utf8');

const SHEET_URL = 'PASTE_YOUR_GOOGLE_SHEET_URL_HERE';

const sheetsNode = (id, name, tab, position) => ({
  id,
  name,
  type: 'n8n-nodes-base.googleSheets',
  typeVersion: 4.5,
  position,
  parameters: {
    operation: 'append',
    documentId: { __rl: true, mode: 'url', value: SHEET_URL },
    sheetName: { __rl: true, mode: 'name', value: tab },
    columns: { mappingMode: 'autoMapInputData', value: {}, matchingColumns: [], schema: [] },
    options: {},
  },
  retryOnFail: true,
  maxTries: 3,
  waitBetweenTries: 3000,
});

const codeNode = (id, name, file, position, eachItem) => ({
  id,
  name,
  type: 'n8n-nodes-base.code',
  typeVersion: 2,
  position,
  parameters: eachItem ? { mode: 'runOnceForEachItem', jsCode: code(file) } : { jsCode: code(file) },
});

const ifNode = (id, name, field, position) => ({
  id,
  name,
  type: 'n8n-nodes-base.if',
  typeVersion: 2.2,
  position,
  parameters: {
    conditions: {
      options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
      conditions: [
        {
          id: `${id}-cond`,
          leftValue: `={{ $json.${field} }}`,
          rightValue: true,
          operator: { type: 'boolean', operation: 'true', singleValue: true },
        },
      ],
      combinator: 'and',
    },
    options: {},
  },
});

const nodes = [
  {
    id: 'webhook',
    name: 'Webhook',
    type: 'n8n-nodes-base.webhook',
    typeVersion: 2,
    position: [0, 300],
    webhookId: '8f1d2c3a-5b6e-4f70-9a81-2b3c4d5e6f70',
    parameters: { httpMethod: 'POST', path: 'intake', responseMode: 'responseNode', options: {} },
  },
  codeNode('validate', 'Validate entry', 'validate-entry.js', [220, 300], false),
  {
    id: 'respond',
    name: 'Respond to sender',
    type: 'n8n-nodes-base.respondToWebhook',
    typeVersion: 1.1,
    position: [440, 80],
    parameters: {
      respondWith: 'json',
      responseBody:
        '={{ JSON.stringify({ received: true, entry_id: $json.entry_id, accepted: $json.valid, reason: $json.reason || undefined }) }}',
      options: { responseCode: 200 },
    },
  },
  ifNode('if-valid', 'Valid?', 'valid', [440, 300]),
  {
    id: 'ai',
    name: 'AI classify (Claude)',
    type: 'n8n-nodes-base.httpRequest',
    typeVersion: 4.2,
    position: [660, 200],
    parameters: {
      method: 'POST',
      url: 'https://api.anthropic.com/v1/messages',
      authentication: 'predefinedCredentialType',
      nodeCredentialType: 'anthropicApi',
      sendHeaders: true,
      headerParameters: { parameters: [{ name: 'anthropic-beta', value: 'server-side-fallback-2026-07-01' }] },
      sendBody: true,
      specifyBody: 'json',
      jsonBody: '={{ JSON.stringify($json.ai_request) }}',
      options: { timeout: 120000 },
    },
    retryOnFail: true,
    maxTries: 3,
    waitBetweenTries: 3000,
    onError: 'continueErrorOutput',
  },
  codeNode('check', 'Check AI output', 'check-ai-output.js', [880, 120], true),
  codeNode('ai-failed', 'AI call failed', 'ai-call-failed.js', [880, 340], true),
  ifNode('if-ok', 'AI output OK?', 'ok', [1100, 120]),
  codeNode('leads-row', 'Leads row', 'leads-row.js', [1320, 40], true),
  sheetsNode('sheet-leads', 'Append to Leads', 'Leads', [1540, 40]),
  codeNode('review-row', 'Review row', 'review-row.js', [1320, 400], true),
  sheetsNode('sheet-review', 'Append to Needs review', 'Needs review', [1540, 400]),
  {
    id: 'note',
    name: 'How this works',
    type: 'n8n-nodes-base.stickyNote',
    typeVersion: 1,
    position: [-20, 520],
    parameters: {
      width: 620,
      height: 240,
      content:
        '## Webhook → AI → Google Sheets\n' +
        '1. **Validate entry** checks required fields before any AI call (settings at the top of the node).\n' +
        '2. **AI classify** asks Claude for fixed fields: category, priority, summary, language.\n' +
        '3. **Check AI output** only passes replies that match those fields.\n' +
        '4. Good rows go to the **Leads** tab. Missing data, AI errors and unusable replies go to **Needs review** with the reason, and the run carries on.\n\n' +
        'Setup: add your Anthropic and Google Sheets credentials, paste your Sheet URL into both Sheets nodes.',
    },
  },
];

const main = (...targets) => targets.map((list) => list.map((node) => ({ node, type: 'main', index: 0 })));
const connections = {
  Webhook: { main: main(['Validate entry']) },
  'Validate entry': { main: main(['Respond to sender', 'Valid?']) },
  'Valid?': { main: main(['AI classify (Claude)'], ['Review row']) },
  'AI classify (Claude)': { main: main(['Check AI output'], ['AI call failed']) },
  'Check AI output': { main: main(['AI output OK?']) },
  'AI output OK?': { main: main(['Leads row'], ['Review row']) },
  'AI call failed': { main: main(['Review row']) },
  'Leads row': { main: main(['Append to Leads']) },
  'Review row': { main: main(['Append to Needs review']) },
};

const workflow = {
  name: 'AI intake: webhook to Google Sheets',
  nodes,
  connections,
  settings: { executionOrder: 'v1' },
  pinData: {},
  meta: { templateCredsSetupCompleted: false },
};

writeFileSync(join(root, 'workflow', 'ai-intake-to-sheets.json'), JSON.stringify(workflow, null, 2) + '\n');
console.log('wrote workflow/ai-intake-to-sheets.json');
