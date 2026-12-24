import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  root: 'web',
  plugins: [react()],
  build: {
    outDir: '../dist/web',
    emptyOutDir: true,
    rollupOptions: {
      onwarn(warning, warn) {
        // zod writes about @__PURE__ in its comments, and Rollup takes that for a broken annotation.
        if (warning.code !== 'INVALID_ANNOTATION') warn(warning);
      },
    },
  },
});
