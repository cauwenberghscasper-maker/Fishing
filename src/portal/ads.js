// Ads only through Bridge. Rewarded: the player asks for it, and the reward comes only for a watched ad.
// Break ads: we choose the moment, Bridge chooses how often (required step 7: no timers of our own).
import { api, setAd, isPlaying, gameplayStart, gameplayStop, log } from './bridge.js';

const FREE_HAULS = 4;                 // the first hauls of a visit are never followed by an ad
const CHEST_EVERY = 5 * 60 * 1000;    // the free chest is a treat, not a tap
const LOAD_LIMIT = 12000, SHOW_LIMIT = 180000;
const REWARDED = ['save_chain', 'double_haul', 'idle_double', 'tide_chest'];

const late = {}, owed = {};           // an ad that went silent and may still come: { kind: stop() }; a reward it paid after we gave up
let busy = false, hauls = 0, chestAt = -Infinity, watched = false, savedLast = false;

// Test ads exist in dev and test builds only: __TEST_BUILD__ is false in a site build, so the code is not even in it.
const fake = __TEST_BUILD__ && ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).get('fakeads') === '1';

/** Playgama 2.2.4: a rescue is never offered after every failure. wire.js reports each lost chain here. */
export function chainLost(offered) { savedLast = !!offered; }

function available(placement) {
  if (busy || late.rewarded || !REWARDED.includes(placement)) return false;
  if (!fake && !api()?.advertisement?.isRewardedSupported) return false;
  return placement !== 'tide_chest' || Date.now() - chestAt >= CHEST_EVERY;
}
/** Hide the button when false. For save_chain: ask before chain:lost is sent (its canSave), not after. */
export const canReward = (placement) => available(placement) && (placement !== 'save_chain' || !savedLast);

/** true only when the ad was watched to the end. */
export async function rewarded(placement) {
  if (!available(placement)) return false;
  const ok = owed[placement] || (await show('rewarded', placement)) === 'rewarded';
  owed[placement] = false;
  if (ok) { watched = true; if (placement === 'tide_chest') chestAt = Date.now(); }
  log(`rewarded:${placement}:${ok}`);
  return ok;
}

/** After the haul reveal is closed. Resolves when play may go on, ad or no ad. */
let current = null;
export function breakAd(placement) { // two systems may ask at the same moment: one haul, one ad
  if (!current) { current = takeBreak(placement); current.finally(() => setTimeout(() => { current = null; }, 500)); }
  return current;
}
async function takeBreak(placement) {
  if (busy) return;
  hauls++;
  const justWatched = watched;
  watched = false;
  if (hauls <= FREE_HAULS || justWatched) return;   // learning the game, or just gave us an ad
  if (!fake && !api()?.advertisement?.isInterstitialSupported) return;
  log(`break:${placement}:${await show('interstitial', placement)}`);
}

async function show(kind, placement) {
  const resume = isPlaying();
  busy = true;
  gameplayStop();
  try {
    if (__TEST_BUILD__ && fake) { setAd(true); return await (await import('./fakeads.js')).fakeAd(kind, placement); }
    return await bridgeAd(kind, placement);
  } catch (e) {
    console.warn('[portal] ad', e);
    return 'failed';
  } finally {
    setAd(false);
    busy = false;
    if (resume) gameplayStart();
  }
}

function bridgeAd(kind, placement) {
  const b = api(), ads = b.advertisement, reward = kind === 'rewarded';
  const event = b.EVENT_NAME[reward ? 'REWARDED_STATE_CHANGED' : 'INTERSTITIAL_STATE_CHANGED'];
  return new Promise((resolve) => {
    let earned = false, timer = 0, gone = false;
    const stop = () => { clearTimeout(timer); ads.off?.(event, on); if (late[kind] === stop) delete late[kind]; };
    const done = (r) => {
      if (gone) { stop(); setAd(false); gameplayStart(); return; }   // the late ad has ended: play on
      clearTimeout(timer);
      if (r === 'timeout' && !earned) { gone = true; late[kind] = stop; timer = setTimeout(stop, SHOW_LIMIT); } else stop();
      resolve(earned ? 'rewarded' : r);
    };
    const limit = (ms) => { clearTimeout(timer); timer = setTimeout(() => done('timeout'), ms); };
    const on = (s) => {
      if (gone) {
        if (s === 'opened') { setAd(true); gameplayStop(); }
        if (s === 'rewarded') owed[placement] = true;
        if (s === 'closed' || s === 'failed') done(s);
        return;
      }
      if (s === 'loading') { setAd(true); limit(LOAD_LIMIT); }
      if (s === 'opened') { setAd(true); limit(SHOW_LIMIT); }
      if (s === 'rewarded') { earned = true; limit(10000); }
      if (s === 'closed' || s === 'failed') done(s);
    };
    late[kind]?.();
    limit(reward ? 8000 : 1500);      // Bridge may skip an early break without a word
    ads.on(event, on);
    if (reward) ads.showRewarded(placement); else ads.showInterstitial(placement);
  });
}
