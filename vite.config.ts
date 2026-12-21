import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { devApi } from './scripts/devApi';

export default defineConfig({
  plugins: [react(), devApi()],
  base: './',
});
