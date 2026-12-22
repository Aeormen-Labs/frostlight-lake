import { defineConfig } from 'vite';
// Relative base so the built folder can be hosted from any path.
export default defineConfig({ base: './', server: { port: 5199, strictPort: true }, build: { chunkSizeWarningLimit: 1200 } });
