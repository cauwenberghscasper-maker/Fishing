// The only door to the game site (Playgama Bridge, or the Wavedash stand-in). Contract: docs/MAKEOVER.md.
// Every call is safe outside a site and never throws. Parts: bridge.js (start, messages, pause and
// sound state), storage.js (the save), ads.js (rewarded and break ads), wire.js (game events to the site).
export { initPortal, gameReady, gameplayStart, gameplayStop, onPlatformState, track, loadProgress, platformId, deviceType } from './bridge.js';
export { loadSave, writeSave, saveUnknown, clearSave } from './storage.js';
export { canReward, rewarded, breakAd } from './ads.js';

export const GAME_TITLE = 'Bigger Fish'; // working title, shown nowhere else as a literal (vite.config.js reads this line)
