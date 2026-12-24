import { defineConfig } from 'vite';

// base './' lets the built site work from any path, including
// https://<user>.github.io/where-is-hardik/
export default defineConfig({
  base: './',
  build: { target: 'es2022' },
});
