import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

// Dev-only: lets the running page save canvas snapshots to .shots/ (used for visual QA).
const shots = {
  name: 'carthago-shots',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/__shot', (req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        const dir = path.resolve('.shots');
        fs.mkdirSync(dir, { recursive: true });
        const name = (new URL(req.url, 'http://x').searchParams.get('n') || 'shot').replace(/[^a-z0-9_-]/gi, '');
        fs.writeFileSync(path.join(dir, name + '.jpg'), Buffer.from(body.split(',')[1] || '', 'base64'));
        res.end('ok');
      });
    });
  },
};

export default defineConfig({
  plugins: [react(), shots],
  server: { port: 5190, host: true },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          r3f: ['@react-three/fiber', '@react-three/drei'],
        },
      },
    },
  },
});
