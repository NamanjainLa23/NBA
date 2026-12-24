import { defineConfig } from 'vite';
import { createApi } from './server/api.js';
import { ROOT } from './server/config.js';

export default defineConfig(({ command }) => ({
  plugins: command === 'serve'
    ? [{ name: 'booking-api', configureServer: (server) => { server.middlewares.use(createApi()); } }]
    : [],
  // never hand out server code, the bookings database or saved emails as static files
  server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', `${ROOT}/server/**`] } },
}));
