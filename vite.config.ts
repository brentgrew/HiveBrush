import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function swarmDevProxyPlugin(): Plugin {
  return {
    name: 'hivebrush-swarm-dev-proxy',
    configureServer(server) {
      server.middlewares.use('/__swarm_proxy', async (req, res) => {
        try {
          const targetBase = String(req.headers['x-swarm-target'] || 'http://localhost:7801').replace(/\/+$/, '');
          const token = String(req.headers['x-swarm-token'] || '');
          const subPath = (req.url || '/').replace(/^\/+/, '');
          const targetUrl = `${targetBase}/${subPath}`;

          const chunks: Buffer[] = [];
          for await (const chunk of req) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          }
          const bodyBuf = Buffer.concat(chunks);

          const headers: Record<string, string> = {};
          if (req.headers['content-type']) {
            headers['Content-Type'] = String(req.headers['content-type']);
          }
          if (token) {
            headers['Cookie'] = `swarm_token=${token}`;
          }

          const upstream = await fetch(targetUrl, {
            method: req.method || 'GET',
            headers,
            body: req.method && !['GET', 'HEAD'].includes(req.method.toUpperCase()) ? bodyBuf : undefined,
          });

          res.statusCode = upstream.status;
          const ct = upstream.headers.get('content-type');
          if (ct) res.setHeader('Content-Type', ct);
          const outBuf = Buffer.from(await upstream.arrayBuffer());
          res.end(outBuf);
        } catch (err) {
          res.statusCode = 502;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
        }
      });
    },
  };
}

const HIVEBRUSH_PORT = Number(process.env.HIVEBRUSH_PORT) || 47831;

export default defineConfig({
  plugins: [react(), swarmDevProxyPlugin()],
  base: './',
  server: {
    port: HIVEBRUSH_PORT,
    strictPort: true,
  },
  preview: {
    port: HIVEBRUSH_PORT,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
