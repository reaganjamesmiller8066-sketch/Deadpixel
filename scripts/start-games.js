process.env.NODE_ENV='production';
process.env.GAME_PORT ||= process.env.PORT||'3001';
const {config}=await import('../server/config.js');
const {createGameHost}=await import('../server/game-host.js');
createGameHost().listen(config.gamePort,()=>console.log('Isolated game host listening on '+config.gamePort));
