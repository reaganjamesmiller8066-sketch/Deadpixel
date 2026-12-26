import { defineConfig } from '@playwright/test';
import { randomUUID } from 'node:crypto';
process.env.E2E_DATA_DIR ||= 'work/e2e-'+randomUUID();
export default defineConfig({
  testDir:'./tests/e2e',timeout:60000,workers:1,fullyParallel:false,
  use:{baseURL:'http://127.0.0.1:3100',viewport:{width:1440,height:900},browserName:'chromium',trace:'retain-on-failure'},
  webServer:{command:'node tests/serve.js',url:'http://127.0.0.1:3100/api/config',timeout:60000,reuseExistingServer:false}
});
