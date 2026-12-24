// Stand-in for Playgama Bridge on sites Bridge does not cover (itch.io, Game Jolt, Newgrounds, own site...).
// Same API as the calls our games make: saves go to this browser, ads are off, rewarded buttons hide themselves.
(function () {
  var P = window.__PORTAL || { id: 'web' }, h = {}, pre = 'save:' + (P.game || 'game') + ':', mem = {};
  var on = function (e, f) { (h[e] = h[e] || []).push(f); };
  var off = function (e, f) { h[e] = (h[e] || []).filter(function (x) { return x !== f; }); };
  var fire = function (e, v) { (h[e] || []).slice().forEach(function (f) { f(v); }); };
  var arr = function (x) { return Array.isArray(x) ? x : [x]; };
  var read = function (k) { try { var v = localStorage.getItem(pre + k); return v === null ? (k in mem ? mem[k] : null) : v; } catch (e) { return k in mem ? mem[k] : null; } };
  var write = function (k, v) { v = typeof v === 'string' ? v : JSON.stringify(v); mem[k] = v; try { localStorage.setItem(pre + k, v); } catch (e) {} };
  var no = function () { return Promise.reject(new Error('not supported here')); };
  var E = { PAUSE_STATE_CHANGED: 'pause', AUDIO_STATE_CHANGED: 'audio', VISIBILITY_STATE_CHANGED: 'visibility',
    INTERSTITIAL_STATE_CHANGED: 'interstitial', REWARDED_STATE_CHANGED: 'rewarded', BANNER_STATE_CHANGED: 'banner' };
  var B = window.bridge = {
    EVENT_NAME: E, __fire: fire,
    initialize: function () { return Promise.resolve(); },
    setGameLoadingProgress: function () {},
    platform: { id: P.id, language: 'en', isAudioEnabled: true, isExternalLinksAllowed: false, on: on, off: off, sendMessage: function () { return Promise.resolve(); } },
    device: { type: matchMedia('(pointer: coarse)').matches ? 'mobile' : 'desktop' },
    storage: {
      get: function (k) { var r = arr(k).map(read); return Promise.resolve(Array.isArray(k) ? r : r[0]); },
      set: function (k, v) { if (Array.isArray(k)) k.forEach(function (x, i) { write(x, v[i]); }); else write(k, v); return Promise.resolve(); },
      delete: function (k) { arr(k).forEach(function (x) { delete mem[x]; try { localStorage.removeItem(pre + x); } catch (e) {} }); return Promise.resolve(); }
    },
    advertisement: { isInterstitialSupported: false, isRewardedSupported: false, isBannerSupported: false, on: on, off: off,
      showInterstitial: function () { fire(E.INTERSTITIAL_STATE_CHANGED, 'failed'); }, showRewarded: function () { fire(E.REWARDED_STATE_CHANGED, 'failed'); },
      showBanner: function () {}, hideBanner: function () {} },
    leaderboards: { type: 'not_available', isSupported: false, setScore: no, getEntries: no },
    multiplayer: { isSupported: false }, payments: { isSupported: false },
    social: { isShareSupported: false, isInviteFriendsSupported: false }, player: { isAuthorizationSupported: false, isAuthorized: false }
  };
  document.addEventListener('visibilitychange', function () { fire(E.PAUSE_STATE_CHANGED, document.hidden); fire(E.AUDIO_STATE_CHANGED, !document.hidden); });
})();
