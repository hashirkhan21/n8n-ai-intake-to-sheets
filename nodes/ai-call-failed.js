// n8n Code node: "AI call failed" (Run Once for Each Item)
// Runs when the AI request still fails after its retries (timeout, 4xx, 5xx).
const source = $('Validate entry').item.json;
const err = ($json && $json.error) || {};
const detail = typeof err === 'string' ? err : err.message || err.description || 'no details';
return {
  json: {
    stage: 'ai_call',
    reason: String(detail).slice(0, 300),
    received_at: source.received_at,
    entry_id: source.entry_id,
    raw: source.raw,
  },
};
