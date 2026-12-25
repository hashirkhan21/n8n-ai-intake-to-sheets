// n8n Code node: "Check AI output" (Run Once for Each Item)
// Reads the Claude response and only lets well-formed results through.
const CATEGORIES = ['sales_lead', 'support_request', 'partnership', 'job_application', 'spam', 'other'];
const PRIORITIES = ['high', 'medium', 'low'];

const source = $('Validate entry').item.json;
const response = $json || {};
const base = {
  stage: 'ai_output',
  received_at: source.received_at,
  entry_id: source.entry_id,
  raw: source.raw,
};

function fail(reason) {
  return { json: { ok: false, reason, ...base } };
}

const stop = response.stop_reason;
if (stop !== 'end_turn') {
  if (stop === 'refusal') return fail('AI declined to classify this entry');
  if (stop === 'max_tokens') return fail('AI reply was cut off (max_tokens)');
  if (stop === 'schema_enforcement_failed') return fail('AI reply did not match the fixed fields');
  return fail(`unexpected AI stop reason: ${stop === undefined ? 'none' : stop}`);
}

const texts = Array.isArray(response.content) ? response.content.filter((b) => b && b.type === 'text') : [];
if (texts.length === 0) return fail('AI reply had no text');

let result;
try {
  result = JSON.parse(texts[texts.length - 1].text);
} catch (e) {
  return fail('AI reply was not valid JSON');
}
if (!result || typeof result !== 'object' || Array.isArray(result)) return fail('AI reply was not a JSON object');

const problems = [];
if (!CATEGORIES.includes(result.category)) problems.push(`unknown category "${result.category}"`);
if (!PRIORITIES.includes(result.priority)) problems.push(`unknown priority "${result.priority}"`);
if (typeof result.summary !== 'string' || result.summary.trim() === '') problems.push('summary is empty');
if (typeof result.language !== 'string' || result.language.trim() === '') problems.push('language is empty');
if (problems.length) return fail('AI reply: ' + problems.join('; '));

// Google Sheets runs a cell that starts with = + - or @ as a formula, so a form
// submission like "=IMPORTXML(...)" could fetch or leak data. A leading ' makes
// Sheets store it as plain text (the ' itself is not shown).
function sheetSafe(value) {
  return typeof value === 'string' && /^[=+\-@\t\r]/.test(value) ? "'" + value : value;
}

const entry = source.entry;
return {
  json: {
    ok: true,
    reason: '',
    ...base,
    row: {
      'Received at': source.received_at,
      'Entry ID': source.entry_id,
      Name: sheetSafe(entry.name),
      Email: sheetSafe(entry.email),
      Message: sheetSafe(entry.message),
      Category: result.category,
      Priority: result.priority,
      Summary: sheetSafe(result.summary.trim()),
      Language: result.language.trim().toLowerCase(),
    },
  },
};
