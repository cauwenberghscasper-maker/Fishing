// Portal contract (STUB, replaced by the portal agent; the exported names and shapes stay the same).
// Every call is safe outside a game site and never throws.
export const GAME_TITLE = 'Bigger Fish'; // working title, shown nowhere else as a literal
export async function initPortal() {}                       // before anything loads
export function gameReady() {}                              // once, when the player can cast
export function gameplayStart() {}                          // control given to the player
export function gameplayStop() {}                           // menu, ad, results
export async function loadSave() { return null; }           // -> string | null
export async function writeSave(_text) {}                   // debounced inside
export function saveUnknown() { return false; }             // true: the save could not be read, never overwrite it
export function onPlatformState(_cb) {}                     // cb({ paused: bool, audio: bool })
export function canReward(_placement) { return false; }     // hide the button when false
export async function rewarded(_placement) { return false; }// true only when the reward was earned
export async function breakAd(_placement) {}                // full-screen ad at a natural pause, resolves when play may go on
export function track(_name, _data) {}                      // analytics event
