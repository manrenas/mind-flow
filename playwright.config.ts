import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  // Medem posições logo a seguir às ações. O movimento tem os seus testes em motion.spec.ts
  use: { baseURL: 'http://localhost:4273', contextOptions: { reducedMotion: 'reduce' } },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run build && npx vite preview --port 4273 --strictPort',
    url: 'http://localhost:4273',
  },
});
