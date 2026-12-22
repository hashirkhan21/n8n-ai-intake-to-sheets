// Local stand-in for the Claude API and Google Sheets, used only by scripts/run-in-n8n.sh.
// Words in the submitted message pick the behaviour:
//   MOCK_AI_DOWN -> HTTP 500 every time, MOCK_NOT_JSON -> prose instead of JSON,
//   MOCK_BAD_CATEGORY -> a category outside the allowed list, MOCK_REFUSAL -> stop_reason "refusal".
import http from 'node:http';

const port = Number(process.env.MOCK_PORT || 5899);
const recorded = { ai_requests: [], sheets: {} };

const reply = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
};
const message = (text, stop = 'end_turn') => ({
  id: 'msg_mock', type: 'message', role: 'assistant', model: 'mock',
  stop_reason: stop, content: text === null ? [] : [{ type: 'thinking', thinking: '' }, { type: 'text', text }],
});

http.createServer((req, res) => {
  let data = '';
  req.on('data', (c) => (data += c));
  req.on('end', () => {
    if (req.method === 'GET' && req.url === '/recorded') return reply(res, 200, recorded);
    let body = {};
    try { body = JSON.parse(data || '{}'); } catch { return reply(res, 400, { error: 'bad json' }); }

    if (req.method === 'POST' && req.url === '/v1/messages') {
      const content = body.messages?.[0]?.content ?? '';
      recorded.ai_requests.push({ headers: { 'x-api-key': req.headers['x-api-key'], 'anthropic-beta': req.headers['anthropic-beta'] }, model: body.model, output_config: body.output_config, content });
      if (content.includes('MOCK_AI_DOWN')) return reply(res, 500, { type: 'error', error: { type: 'api_error', message: 'mock outage' } });
      if (content.includes('MOCK_NOT_JSON')) return reply(res, 200, message('Sure! This looks like a sales lead.'));
      if (content.includes('MOCK_REFUSAL')) return reply(res, 200, message(null, 'refusal'));
      if (content.includes('MOCK_BAD_CATEGORY')) return reply(res, 200, message(JSON.stringify({ category: 'urgent', priority: 'high', summary: 'x', language: 'english' })));
      const support = /damaged|broken|error|refund/i.test(content);
      return reply(res, 200, message(JSON.stringify({
        category: support ? 'support_request' : 'sales_lead',
        priority: support ? 'medium' : 'high',
        summary: support ? 'Customer reports a damaged order and a tracking error.' : 'Asks for a quote and a call.',
        language: 'English',
      })));
    }
    const m = req.url.match(/^\/sheets\/(.+)$/);
    if (req.method === 'POST' && m) {
      const tab = decodeURIComponent(m[1]);
      (recorded.sheets[tab] ??= []).push(body);
      return reply(res, 200, { ok: true });
    }
    reply(res, 404, { error: 'not found' });
  });
}).listen(port, '127.0.0.1', () => console.log(`mock listening on ${port}`));
