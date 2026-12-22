// n8n Code node: "Review row" (Run Once for Each Item)
// Exactly the columns of the "Needs review" tab.
const STAGES = {
  validation: 'Missing or invalid data',
  ai_call: 'AI request failed',
  ai_output: 'AI reply not usable',
};
return {
  json: {
    'Received at': $json.received_at,
    'Entry ID': $json.entry_id,
    Stage: STAGES[$json.stage] || $json.stage || 'unknown',
    Reason: $json.reason || 'no reason given',
    'Raw data': $json.raw === undefined ? '' : $json.raw,
  },
};
