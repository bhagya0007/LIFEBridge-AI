import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
export default defineConfig(({ mode }) => ({
  plugins: mode === 'portable' ? [viteSingleFile()] : [],
  base: './',
  build: { target: 'es2022', outDir: mode === 'portable' ? 'portable' : 'dist' },
}))
