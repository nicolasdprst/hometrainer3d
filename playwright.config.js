import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'

const previewPort = Number(process.env.VELOSIM_PREVIEW_PORT || 5188)
const channel = process.env.VELOSIM_CHROME || (existsSync('/usr/bin/google-chrome') ? 'chrome' : undefined)
export default defineConfig({
  testDir: './tests/browser',
  workers: 1,
  timeout: 90000,
  expect: { timeout: 14000 },
  use: {
    browserName: 'chromium',
    channel,
    baseURL: 'http://127.0.0.1:5187',
    viewport: { width: 1024, height: 768 },
    hasTouch: true,
    screenshot: 'only-on-failure',
    launchOptions: {
      args: [
        '--enable-experimental-web-platform-features',
        ...(process.env.VELOSIM_GPU === 'vulkan'
          ? ['--enable-gpu', '--use-angle=vulkan', '--ignore-gpu-blocklist']
          : ['--enable-unsafe-swiftshader']),
      ],
    },
  },
  webServer: [{
    command: 'npm run dev -- --host 127.0.0.1 --port 5187 --strictPort',
    url: 'http://127.0.0.1:5187',
    reuseExistingServer: false,
  }, {
    command: `npm run build:test && npm run preview -- --outDir .local/qa-dist --host 127.0.0.1 --port ${previewPort} --strictPort`,
    url: `http://127.0.0.1:${previewPort}`,
    reuseExistingServer: false,
  }],
})
