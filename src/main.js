// BOUNCE HERO: entry point.
import { Game } from './game.js';
import { LEVELS } from './levels-data.js';
import { Level } from './level.js';
import { CONFIG } from './config.js';

const game = new Game();
// exposed for debugging and the level test bot (tools/test-levels.js)
window.BH = { game, LEVELS, Level, CONFIG };
