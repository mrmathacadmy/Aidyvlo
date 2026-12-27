const { defineConfig } = require("@playwright/test");

const targetUrl = process.env.TARGET_URL || "";
const localRun = !targetUrl;

module.exports = defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  reporter: [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]],
  outputDir: "test-results",
  timeout: 30000,
  use: {
    baseURL: targetUrl || "http://127.0.0.1:4173",
    browserName: "chromium",
    headless: true,
    trace: "retain-on-failure",
    screenshot: "only-on-failure"
  },
  ...(localRun ? {
    webServer: {
      command: "python3 -m http.server 4173 --bind 127.0.0.1",
      url: "http://127.0.0.1:4173",
      reuseExistingServer: !process.env.CI,
      timeout: 15000
    }
  } : {})
});
