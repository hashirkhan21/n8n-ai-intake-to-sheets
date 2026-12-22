# Setup and settings

## Credentials

- **Anthropic:** in n8n, Credentials → New → Anthropic, paste an API key from the Claude Console. Select it in the **AI classify (Claude)** node.
- **Google Sheets:** Credentials → New → Google Sheets OAuth2 (or a service account shared on the Sheet). Select it in both Sheets nodes.

No keys are stored in the workflow file.

## The Google Sheet

Two tabs, headers in row 1, spelled exactly:

| Tab | Headers |
|---|---|
| `Leads` | Received at, Entry ID, Name, Email, Message, Category, Priority, Summary, Language |
| `Needs review` | Received at, Entry ID, Stage, Reason, Raw data |

The Sheets nodes use auto-mapping, so the Code nodes before them output exactly these keys. To add a column, add the header in the Sheet and the key in `nodes/check-ai-output.js` (Leads) or `nodes/review-row.js` (Needs review), then run `node scripts/build-workflow.mjs` and re-import.

## Settings in "Validate entry"

| Setting | Default | Meaning |
|---|---|---|
| `REQUIRED_FIELDS` | name, email, message | Missing or blank ones send the entry to Needs review |
| `MIN_MESSAGE_LENGTH` / `MAX_MESSAGE_LENGTH` | 5 / 5000 | Message length limits |
| `MODEL` | claude-opus-5-6 | AI model |
| `EFFORT` | low | How much the model thinks; low suits classification |
| `CATEGORIES` / `PRIORITIES` | see the node | The only values the AI may return |
| `INSTRUCTIONS` | see the node | Your classification rules, in plain words |

If you change `CATEGORIES` or `PRIORITIES`, change the same lists at the top of **Check AI output**.

## What the sender gets back

```json
{ "received": true, "entry_id": "123-1", "accepted": false, "reason": "email is missing" }
```

`accepted: true` means the entry passed the checks and went to the AI. Whether the AI step then succeeded is recorded in the Sheet, not in this reply, so a slow AI never makes the sender wait.

## Switching AI provider

Only **AI classify (Claude)** and the reading part of **Check AI output** know about the provider:

1. Point the HTTP Request node at the other provider's endpoint and credential, and change `buildAiRequest()` in **Validate entry** to that provider's request format (keep a JSON schema for the four fields).
2. In **Check AI output**, change how the text and stop reason are read from the reply. The checks on the values stay as they are.

## Error handling summary

| Problem | Where it ends up |
|---|---|
| Body not JSON, required field missing or blank, bad email, message too short or long | Needs review, stage "Missing or invalid data" |
| AI API error, timeout or outage (after 3 tries) | Needs review, stage "AI request failed" |
| AI reply cut off, declined, not JSON, or a value outside the allowed lists | Needs review, stage "AI reply not usable" |
| Google Sheets error | The Sheets node retries 3 times; if it still fails, the execution shows as failed in n8n's Executions list |
