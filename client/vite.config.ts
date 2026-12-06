import react from '@vitejs/plugin-react';
import {defineConfig} from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // In dev, forward API calls to the Express server. In production both are
    // served from the same Vercel domain, so no proxy or CORS is needed.
    proxy: {'/api': 'http://localhost:3001'},
  },
  test: {
    environment: 'jsdom',
    // Fixture timestamps are checked as Chicago dates, whatever the machine's zone.
    env: {TZ: 'America/Chicago'},
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    // A whole page renders in jsdom, which can take seconds when the machine
    // is busy (a build or lint alongside), so a test gets room before it fails.
    testTimeout: 15_000,
  },
});
