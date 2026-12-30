import { defineConfig, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { GET } from './api/news';
import vercel from './vercel.json';

/** Runs the news function locally, as Vercel does online. */
function newsApi(): Plugin {
  const handle: Connect.SimpleHandleFunction = (_req, res) => void GET().then(async (reply) => {
    res.writeHead(reply.status, Object.fromEntries(reply.headers));
    res.end(await reply.text());
  });
  return {
    name: 'news-api',
    configureServer: (s) => void s.middlewares.use('/api/news', handle),
    configurePreviewServer: (s) => void s.middlewares.use('/api/news', handle),
  };
}

export default defineConfig({
  plugins: [react(), newsApi()],
  // Preview with the same security rules as the live site, so problems show up before deploying.
  preview: { headers: Object.fromEntries(vercel.headers[0]!.headers.map((h) => [h.key, h.value])) },
  optimizeDeps: { exclude: ['lucide-react'] },
});
