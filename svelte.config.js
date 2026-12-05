import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

export default {
  preprocess: vitePreprocess(),
  kit: {
    // Single page, no server rendering: the Worker serves ./build as static assets.
    adapter: adapter({ pages: 'build', assets: 'build', fallback: undefined, strict: false })
  }
};
