import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // During "npm run dev", forward /api calls to the backend so there is no CORS hassle.
    proxy: { '/api': process.env.VITE_API_PROXY || 'http://127.0.0.1:3001' },
  },
});
