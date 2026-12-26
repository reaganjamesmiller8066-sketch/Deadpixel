import { existsSync } from 'node:fs';
if (existsSync('.env')) process.loadEnvFile('.env');

export const config = {
  port: Number(process.env.PORT || 3000),
  gamePort: Number(process.env.GAME_PORT || 3001),
  mode: process.env.DATA_MODE || 'local',
  production: process.env.NODE_ENV === 'production',
  appOrigin: process.env.APP_ORIGIN || 'http://127.0.0.1:3000',
  gameOrigin: process.env.GAME_ORIGIN || 'http://localhost:3001',
  dataDir: process.env.DATA_DIR || 'work/data',
  projectId: process.env.FIREBASE_PROJECT_ID,
  storage: process.env.STORAGE_MODE || 'local',
  externalHosts: (process.env.EXTERNAL_GAME_HOSTS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean),
  maxZip: 100 * 1024 * 1024,
  maxExtract: 300 * 1024 * 1024,
};
if (new URL(config.appOrigin).origin === new URL(config.gameOrigin).origin) {
  throw new Error('Game hosting must use a separate origin.');
}
if (config.production && (config.mode !== 'firebase' || config.storage !== 'r2' ||
    !config.appOrigin.startsWith('https://') || !config.gameOrigin.startsWith('https://') ||
    new URL(config.appOrigin).hostname === new URL(config.gameOrigin).hostname)) {
  throw new Error('Production requires Firebase, R2, HTTPS and separate app/game hostnames.');
}
