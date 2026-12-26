process.env.DATA_MODE='local';process.env.STORAGE_MODE='local';
process.env.DATA_DIR=process.env.E2E_DATA_DIR;process.env.PORT='3100';process.env.GAME_PORT='3101';
process.env.APP_ORIGIN='http://127.0.0.1:3100';process.env.GAME_ORIGIN='http://localhost:3101';
process.env.EXTERNAL_GAME_HOSTS='games.example.org';process.env.SERVE_BUILD='1';process.env.NODE_ENV='development';
await import('../server/index.js');
