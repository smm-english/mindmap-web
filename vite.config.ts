import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    manifest: 'mindloom-build.json',
  },
  test: {
    include: ['src/**/*.test.ts'],
  },
})
