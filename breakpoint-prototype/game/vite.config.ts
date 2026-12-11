import {defineConfig} from 'vite';

// Relative base so the build also works from a file or a Capacitor WebView (Stage B).
export default defineConfig({
  base: './',
  build: {outDir: 'dist', target: 'es2022', sourcemap: false},
});
