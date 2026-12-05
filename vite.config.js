import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [sveltekit()],
  server: {
    // `npm run dev` + `npm run dev:worker` in a second terminal
    proxy: { '/ws': { target: 'ws://localhost:8787', ws: true } }
  }
});
