# Sample run in a real self-hosted n8n

Produced by `scripts/run-in-n8n.sh` on 2026-12-22 with n8n 2.50.18 (self-hosted, Node 24).
The Claude API and Google Sheets were replaced by `scripts/mock-server.mjs`, so this shows the routing and error handling, not real AI answers.

| Result | Case | Webhook reply | Tab | Details |
|---|---|---|---|---|
| PASS | good sales lead | 200 accepted=true | Leads | sales_lead, high |
| PASS | good support request | 200 accepted=true | Leads | support_request, medium |
| PASS | missing email | 200 accepted=false | Needs review | Missing or invalid data: email is missing |
| PASS | invalid email | 200 accepted=false | Needs review | Missing or invalid data: email is not a valid address |
| PASS | AI service down (500 on every try) | 200 accepted=true | Needs review | AI request failed: 500 - "{\"type\":\"error\",\"error\":{\"type\":\"api_error\",\"message\":\"mock outage\"}}" |
| PASS | AI replies with prose, not JSON | 200 accepted=true | Needs review | AI reply not usable: AI reply was not valid JSON |
| PASS | AI picks a category outside the list | 200 accepted=true | Needs review | AI reply not usable: AI reply: unknown category "urgent" |
| PASS | AI declines | 200 accepted=true | Needs review | AI reply not usable: AI declined to classify this entry |
| PASS | good entry after the failures | 200 accepted=true | Leads | sales_lead, high |

AI calls made: 9 (outage case tried 3 times)
Invalid entries sent to the AI: no
AI request: model=claude-opus-5-6, format=json_schema, effort=low, beta header=server-side-fallback-2026-07-01
Rows written: Leads 3, Needs review 7 (includes the start-up probe)

All checks passed
