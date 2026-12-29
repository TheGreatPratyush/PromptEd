const http = require('http');

const PORT = Number(process.env.OAUTH_HELPER_PORT) || 1455;
const BACKEND_URL = (
  process.env.BACKEND_URL || 'https://prompted-w9ie.onrender.com'
).replace(/\/$/, '');

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);

  if (url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', service: 'prompted-oauth-helper' }));
    return;
  }

  if (url.pathname !== '/auth/callback') {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
    return;
  }

  const payload = {
    code: url.searchParams.get('code') || undefined,
    state: url.searchParams.get('state') || undefined,
    client_id: url.searchParams.get('client_id') || undefined,
    error: url.searchParams.get('error') || undefined,
    error_description: url.searchParams.get('error_description') || undefined,
    scope: url.searchParams.get('scope') || undefined,
  };

  try {
    const response = await fetch(`${BACKEND_URL}/api/auth/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok || !data.success) {
      res.writeHead(response.status || 400, { 'Content-Type': 'text/html' });
      res.end(
        `<!doctype html><html><body style="font-family:system-ui;padding:2rem;">
          <h2>Sign-in failed</h2>
          <p>${data.message || 'Could not complete ChatGPT sign-in.'}</p>
        </body></html>`
      );
      return;
    }

    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(
      `<!doctype html><html><body style="font-family:system-ui;padding:2rem;">
        <h2>PromptEd sign-in complete</h2>
        <p>You can close this tab and return to your AI website.</p>
      </body></html>`
    );
  } catch {
    res.writeHead(502, { 'Content-Type': 'text/html' });
    res.end(
      `<!doctype html><html><body style="font-family:system-ui;padding:2rem;">
        <h2>Backend unreachable</h2>
        <p>Could not reach ${BACKEND_URL}. Please try again.</p>
      </body></html>`
    );
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`PromptEd OAuth helper listening on http://127.0.0.1:${PORT}`);
  console.log(`Forwarding callbacks to ${BACKEND_URL}/api/auth/exchange`);
});
