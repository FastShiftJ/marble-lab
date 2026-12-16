import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    target: 'es2022',
    assetsInlineLimit: 0,
    // Rapier (compat) bettet sein WASM als Base64 ein (~4,3 MB roh, ~1,6 MB komprimiert);
    // der Chunk wird über _headers dauerhaft gecacht.
    chunkSizeWarningLimit: 4500,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          rapier: ['@dimforge/rapier3d-compat'],
        },
      },
    },
  },
  server: { host: true },
});
