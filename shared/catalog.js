export const categories = [
  { slug:'all-games', title:'All Games', description:'Every published game in the arcade.', virtual:true },
  { slug:'arcade', title:'Arcade', description:'Quick reflexes and high-score runs.' },
  { slug:'puzzle', title:'Puzzle', description:'Patterns, logic and satisfying solutions.' },
  { slug:'action', title:'Action', description:'Fast-paced challenges and precision.' },
  { slug:'strategy', title:'Strategy', description:'Plan ahead and make every move count.' },
  { slug:'relax', title:'Relax', description:'Take a slower, more considered approach.' }
];
export const seeds = [
  { slug:'chrome-drift', title:'Chrome Drift', category:'arcade', mode:'orbit', color:'#0647F8', tags:['space','survival','reflex'], description:'Slip through an orbit of shifting obstacles. Find your rhythm, collect energy and keep the drift alive.', controls:'Arrow keys or A / D to orbit. Drag or use the on-screen controls on touch screens.', short:'An orbital arcade run through shifting geometry.' },
  { slug:'prism-stack', title:'Prism Stack', category:'puzzle', mode:'stack', color:'#F3A4D5', tags:['timing','blocks','precision'], description:'Stack luminous prisms with precision. Time each drop to build the tallest stable tower.', controls:'Press Space or tap to drop a block.', short:'Build a tower one perfectly timed drop at a time.' },
  { slug:'circuit-trace', title:'Circuit Trace', category:'strategy', mode:'trace', color:'#B7F04B', tags:['logic','grid','patterns'], description:'Trace a connected circuit across the grid. Visit every node once and avoid crossing your path.', controls:'Use arrow keys or tap adjacent grid cells. R restarts the circuit.', short:'Connect the nodes without crossing your path.' },
  { slug:'signal-rush', title:'Signal Rush', category:'action', mode:'signal', color:'#FF754B', tags:['reaction','speed','reflex'], description:'Catch the signals as they appear. Build a streak by choosing the right symbol before time runs out.', controls:'Press the matching number key or tap a numbered signal.', short:'Catch a sequence of fast-moving signals.' },
  { slug:'mono-puzzle', title:'Mono Puzzle', category:'puzzle', mode:'lights', color:'#B2B6FF', tags:['logic','tiles','patterns'], description:'Switch every tile to the same state. Each move toggles the tile and its neighbors.', controls:'Select a tile with the pointer or keyboard.', short:'A minimal grid puzzle with a hidden pattern.' },
  { slug:'tidal-forms', title:'Tidal Forms', category:'relax', mode:'bubbles', color:'#61C8C5', tags:['calm','timing','collect'], description:'Guide a small light through a field of drifting forms. Collect points at your own pace.', controls:'Move with the arrow keys or drag your light.', short:'Collect drifting lights in a calm, open field.' },
  { slug:'vector-vault', title:'Vector Vault', category:'strategy', mode:'maze', color:'#E7D35F', tags:['maze','logic','navigation'], description:'Navigate a generated maze and find the exit. Try to solve it in as few moves as possible.', controls:'Use arrow keys or the directional buttons to move.', short:'Find your way through a procedural maze.' },
  { slug:'cipher-sprint', title:'Cipher Sprint', category:'puzzle', mode:'cipher', color:'#E85E60', tags:['math','speed','challenge'], description:'Solve a timed sequence of number ciphers. Verified runs can appear on the game leaderboard.', controls:'Type the answer and press Enter. Finish all ten questions.', short:'Solve number ciphers against the clock.' }
];
