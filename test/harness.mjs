// Runs an n8n Code node script outside n8n with the few globals it uses:
// $input.all(), $json, $execution.id and $('Node name').item.json.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const nodeCode = (file) => readFileSync(join(root, 'nodes', file), 'utf8');

export function runAll(file, items, { executionId = '101' } = {}) {
  const fn = new Function('$input', '$execution', nodeCode(file));
  return fn({ all: () => items.map((json) => ({ json })) }, { id: executionId });
}

export function runEach(file, json, refs = {}) {
  const $ = (name) => {
    if (!(name in refs)) throw new Error(`no stub for node "${name}"`);
    return { item: { json: refs[name] } };
  };
  const fn = new Function('$json', '$', nodeCode(file));
  return fn(json, $);
}

export const sample = (name) => JSON.parse(readFileSync(join(root, 'samples', name), 'utf8'));
