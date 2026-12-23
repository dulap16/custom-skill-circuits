import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { devApi } from './scripts/devApi.ts';

export default defineConfig({
  plugins: [react(), devApi()],
  base: './',
  // These change while studying; they aren't part of the app's code.
  server: { watch: { ignored: ['**/progress.json', '**/progress.json.tmp', '**/explanations/**', '**/books/**'] } },
});
