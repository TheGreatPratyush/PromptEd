const express = require('express');
const openaiService = require('./services/openaiService');

function createOAuthApp() {
  const app = express();

  app.get('/auth/callback', async (req, res) => {
    try {
      await openaiService.handleOAuthCallback(req.query);

      res.status(200).send(`
        <!DOCTYPE html>
        <html>
          <head>
            <title>Universal Agent</title>
            <style>
              body { font-family: system-ui, -apple-system, sans-serif; padding: 2rem; color: #171717; }
            </style>
          </head>
          <body>
            <h2>Sign in with ChatGPT complete</h2>
            <p>You can close this browser tab and return to Universal Agent.</p>
          </body>
        </html>
      `);
    } catch (error) {
      const status = error.statusCode || 400;
      res.status(status).send(`
        <!DOCTYPE html>
        <html>
          <head><title>Universal Agent — Sign in Error</title></head>
          <body style="font-family: system-ui, -apple-system, sans-serif; padding: 2rem; color: #171717;">
            <h2>Authorization failed</h2>
            <p>${error.message || 'Could not complete ChatGPT sign-in.'}</p>
          </body>
        </html>
      `);
    }
  });

  app.get('/health', (_req, res) => {
    res.json({
      success: true,
      service: 'Universal Agent OAuth Server',
      status: 'running',
    });
  });

  return app;
}

function startOAuthServer(port = 1455) {
  const app = createOAuthApp();
  const server = app.listen(port, '127.0.0.1', () => {
    console.log(`OAuth loopback listener running at http://127.0.0.1:${port}`);
  });
  return server;
}

if (require.main === module) {
  startOAuthServer();
}

module.exports = {
  createOAuthApp,
  startOAuthServer,
};
