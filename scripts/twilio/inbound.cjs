// Deploy with Protected visibility only. Twilio validates the inbound signature.
exports.handler = async function (context, event, callback) {
  const response = new Twilio.Response();
  const finish = code => {
    response.setStatusCode(code);
    response.appendHeader('Content-Type', 'text/xml');
    response.setBody(code === 200 ? '<Response/>' : '');
    callback(null, response);
  };
  const { ACCOUNT_SID, N8N_INBOUND_SECRET, N8N_INBOUND_URL } = context;
  if (!ACCOUNT_SID || !N8N_INBOUND_SECRET || N8N_INBOUND_SECRET.length < 32 ||
      !/^https:\/\/automation\.example\.com\/webhook\/[a-z0-9_/-]+$/i.test(N8N_INBOUND_URL || '')) return finish(503);
  const {request, ...fields} = event;
  if (fields.AccountSid !== ACCOUNT_SID || !/^(SM|MM)[a-f0-9]{32}$/i.test(fields.MessageSid) ||
      !Object.values(fields).every(value => typeof value === 'string')) return finish(403);
  try {
    const result = await fetch(N8N_INBOUND_URL, {
      method:'POST', redirect:'error', signal:AbortSignal.timeout(7500),
      headers:{'X-SiteDesk-Ingress':N8N_INBOUND_SECRET},
      body:new URLSearchParams(fields)
    });
    return finish(result.ok ? 200 : 502);
  } catch { return finish(502); }
};
