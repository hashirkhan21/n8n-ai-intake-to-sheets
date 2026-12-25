# n8n AI intake: webhook → AI classification → Google Sheets

[![tests](https://github.com/hashirkhan21/n8n-ai-intake-to-sheets/actions/workflows/tests.yml/badge.svg)](https://github.com/hashirkhan21/n8n-ai-intake-to-sheets/actions/workflows/tests.yml)

An importable n8n workflow that receives form submissions on a webhook, checks them, asks an AI model to sort each one into fixed fields, and writes the result to Google Sheets. Anything incomplete, invalid or not usable goes to a separate **Needs review** tab with the reason, and the rest of the submissions keep flowing.

```mermaid
flowchart LR
  W[Webhook] --> V[Validate entry]
  V --> R[Respond to sender]
  V -->|valid| A[AI classify]
  V -->|missing or invalid| RR[Review row]
  A -->|reply| C[Check AI output]
  A -->|error after 3 tries| F[AI call failed] --> RR
  C -->|fixed fields OK| L[Leads row] --> SL[(Sheet: Leads)]
  C -->|unusable reply| RR --> SR[(Sheet: Needs review)]
```

## What each step does

| Step | What it does |
|---|---|
| **Webhook** | `POST /webhook/intake` with a JSON body. |
| **Validate entry** | Checks the required fields (`name`, `email`, `message` by default), trims them (field names match in any case, so `Email` works too), checks the email format and message length. Bad entries never reach the AI, so they cost nothing. |
| **Respond to sender** | Answers at once with `{ received, entry_id, accepted, reason }`, so the sender knows if the entry was rejected and why. |
| **AI classify** | Sends only the name and message to the AI with your instructions and a fixed output schema: `category`, `priority`, `summary`, `language`. Retries 3 times, 120 s timeout. |
| **Check AI output** | Accepts the reply only if it finished normally, is valid JSON and every value is one of the allowed ones. |
| **AI call failed** | Catches outages, timeouts and API errors after the retries, so one failure never stops the workflow. |
| **Leads / Needs review** | Append rows to two tabs of your Google Sheet. |

Columns written:

- **Leads:** Received at, Entry ID, Name, Email, Message, Category, Priority, Summary, Language
- **Needs review:** Received at, Entry ID, Stage, Reason, Raw data

Text that starts with `=`, `+`, `-` or `@` is written with a leading `'`, so Google Sheets stores it as plain text instead of running it as a formula (a form field like `=IMPORTXML(...)` could otherwise fetch or leak sheet data).

## Set it up

1. In n8n: **Workflows → Import from file** and pick `workflow/ai-intake-to-sheets.json`.
2. Create a Google Sheet with two tabs named `Leads` and `Needs review`, with the column headers above in row 1.
3. Open both Google Sheets nodes: choose your Google Sheets credential and paste the Sheet URL.
4. Open **AI classify (Claude)** and choose an Anthropic credential (your API key).
5. Change the settings at the top of **Validate entry** to match your form: required fields, categories, priorities and the instructions text.
6. Activate the workflow and send a test:

```bash
curl -X POST https://YOUR-N8N/webhook/intake \
  -H 'content-type: application/json' \
  -d '{"name":"Sara","email":"sara@example.com","message":"Can I get a quote for 200 boxes?"}'
```

More detail, including how to switch to another AI provider: [docs/setup.md](docs/setup.md).

## AI model

The AI step calls the Claude Messages API with `claude-opus-5-6`, low effort and structured outputs (`output_config.format` with a JSON schema), so the reply has to match the fixed fields. Server-side refusal fallbacks are turned on. The model, effort and categories are plain settings at the top of **Validate entry**. Claude Opus 5.6 needs your Anthropic organization to keep 30-day data retention; under zero data retention, set `MODEL` to `claude-opus-5-5`. Any other model can be used by changing the one HTTP Request node (see docs/setup.md); the checks after it stay the same.

## Tests

```bash
npm test                      # 19 unit and structure tests, no n8n needed
N8N_BIN=/path/to/n8n ./scripts/run-in-n8n.sh   # end-to-end run in a throwaway self-hosted n8n
```

- `test/` runs the exact JavaScript inside each Code node against sample submissions and sample AI replies, and checks the workflow file: every node reachable, every failure path ending in Needs review, no keys or sheet IDs inside, and the JSON matching the scripts in `nodes/`.
- `scripts/run-in-n8n.sh` imports and activates the workflow in a real n8n, posts 9 cases to the webhook and checks which tab each one lands in. Results: [samples/sample-run.md](samples/sample-run.md).

## What has and hasn't been tested

- Tested: the workflow imported and ran in a self-hosted **n8n 2.50.18**, with the AI API and Google Sheets replaced by a local mock (`scripts/mock-server.mjs`). Good entries, missing and invalid fields, an AI outage (3 tries, then Needs review), a non-JSON reply, a wrong category and a refusal were all routed correctly, and a good entry after the failures still went through.
- Not tested yet: a live Anthropic API key, a real Google Sheet, n8n Cloud and n8n 1.x. Those need real credentials and are the first thing to check on a client's setup.

## Files

```
workflow/ai-intake-to-sheets.json   import this into n8n (built from nodes/)
nodes/*.js                          the JavaScript of each Code node
scripts/build-workflow.mjs          rebuilds the workflow file after editing nodes/
scripts/run-in-n8n.sh               end-to-end run in real n8n with mocks
scripts/mock-server.mjs             stand-in for the AI API and Google Sheets
samples/                            test submissions, AI replies and the sample run
docs/setup.md                       setup, settings and switching provider
```

Sample names and messages are made up.
