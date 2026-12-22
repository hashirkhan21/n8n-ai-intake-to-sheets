// Copies the workflow for a local test run: the Claude call and both Google Sheets
// nodes are pointed at scripts/mock-server.mjs. Everything else is left as it is.
import { readFileSync, writeFileSync } from 'node:fs';

const [src, dest, port = '5899'] = process.argv.slice(2);
const wf = JSON.parse(readFileSync(src, 'utf8'));
const base = `http://127.0.0.1:${port}`;

wf.id = 'aiIntakeTest01';
wf.name += ' (local test)';
wf.active = false;
wf.nodes = wf.nodes.map((node) => {
  if (node.name === 'AI classify (Claude)') {
    const p = { ...node.parameters, url: `${base}/v1/messages`, authentication: 'none' };
    delete p.nodeCredentialType;
    p.headerParameters = { parameters: [...p.headerParameters.parameters, { name: 'x-api-key', value: 'test-key' }] };
    return { ...node, parameters: p, waitBetweenTries: 1000 };
  }
  if (node.type === 'n8n-nodes-base.googleSheets') {
    const tab = node.parameters.sheetName.value;
    return {
      id: node.id, name: node.name, type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: node.position,
      parameters: { method: 'POST', url: `${base}/sheets/${encodeURIComponent(tab)}`, sendBody: true, specifyBody: 'json', jsonBody: '={{ JSON.stringify($json) }}', options: {} },
    };
  }
  return node;
});
writeFileSync(dest, JSON.stringify(wf, null, 2));
console.log(`wrote ${dest}`);
