import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  define: {
    // Shims for browser builds that reference Node globals
    global: 'window',
    'process.env': {},
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  optimizeDeps: {
    // Ensure these deps are pre-bundled to avoid CJS/UMD pitfalls
    include: ['@tensorflow/tfjs', '@tensorflow-models/coco-ssd', 'protobufjs', 'long'],
    exclude: ['@tensorflow/tfjs'],
  },
})

