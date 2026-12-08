import { defineConfig } from 'vitest/config'
import path from 'path'

// Testes de contrato (Pact, consumidor): geram contracts/pacts/*.json. Separados do `npm test`.
export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['src/__tests__/contract/**/*.pact.test.ts'],
    testTimeout: 30000,
    // apaga os pacts antes de gerar: interação removida do teste some do arquivo (o modo padrão é merge)
    globalSetup: ['./src/__tests__/contract/globalSetup.ts'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
