import { defineConfig } from "vitest/config";

export default defineConfig({
  testTimeout: 30000,
  // Override any test file timeouts
  // globalSetup and globalTeardown are not supported in vitest 4 config
});
