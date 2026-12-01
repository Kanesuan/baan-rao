import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages serves the site from /<repo>/
export default defineConfig({
  plugins: [react()],
  base: '/baan-rao/',
});
