// n8n Code node: "Review row" (Run Once for Each Item)
// Exactly the columns of the "Needs review" tab.
const STAGES = {
  validation: 'Missing or invalid data',
  ai_call: 'AI request failed',
  ai_output: 'AI reply not usable',
};
// Google Sheets runs a cell that starts with = + - or @ as a formula, so a form
// submission like "=IMPORTXML(...)" could fetch or leak data. A leading ' makes
// Sheets store it as plain text (the ' itself is not shown).
function sheetSafe(value) {
  return typeof value === 'string' && /^[=+\-@\t\r]/.test(value) ? "'" + value : value;
}

return {
  json: {
    'Received at': $json.received_at,
    'Entry ID': $json.entry_id,
    Stage: STAGES[$json.stage] || $json.stage || 'unknown',
    Reason: sheetSafe($json.reason || 'no reason given'),
    'Raw data': $json.raw === undefined ? '' : sheetSafe($json.raw),
  },
};
