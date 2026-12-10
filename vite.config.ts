import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './',
  plugins: [react()],
  // Numéro de build (BUILD_ID=$(date +%s)) comparé à releases/version.json pour les mises à jour
  define: { __BUILD__: Number(process.env.BUILD_ID ?? 0) },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
