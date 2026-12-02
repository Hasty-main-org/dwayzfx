import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { FaqRequestError, handleFaqPost } from './server/faqHandler';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const isProduction = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT) || 3000;

  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));

  app.post('/api/faq', async (req, res) => {
    try {
      const result = await handleFaqPost(req.body);
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json(result);
    } catch (err) {
      res.setHeader('Cache-Control', 'no-store');
      if (err instanceof FaqRequestError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      res.status(500).json({
        error: 'Unexpected server error while processing FAQ request.',
      });
    }
  });

  app.all('/api/faq', (_req, res) => {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed. Use POST.' });
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtml = path.join(distDir, 'index.html');

    app.use(express.static(distDir, { index: false }));

    app.get('/{*splat}', (_req, res) => {
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
        return;
      }
      res.status(404).send('Production build not found. Run npm run build first.');
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`DWAYZ server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
