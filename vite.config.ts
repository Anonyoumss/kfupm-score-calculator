import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/kfupm-score-calculator/',
  plugins: [react()],
  server: { port: 5173 },
});
