// Wavedash injects its own global and keeps the game hidden until Wavedash.init(). A hidden frame gets no animation
// frames, so a game that reports "ready" from its first drawn frame would wait forever: show it once the page has
// loaded, or earlier when the game says it is ready. The game shows its own title screen meanwhile.
(function () {
  var B = window.bridge, send = B.platform.sendMessage, shown = false;
  var W = function (f) { try { if (window.Wavedash) { f(window.Wavedash); return true; } } catch (e) {} return false; };
  var show = function () { if (shown) return; shown = W(function (w) { w.updateLoadProgressZeroToOne(1); w.init(); }); };
  B.setGameLoadingProgress = function (p) { W(function (w) { w.updateLoadProgressZeroToOne(p / 100); }); };
  B.platform.sendMessage = function (m) { if (m === 'game_ready') show(); return send(m); };
  W(function (w) { w.updateLoadProgressZeroToOne(0.2); });
  window.addEventListener('load', function () { var n = 0, t = setInterval(function () { show(); if (shown || ++n > 60) clearInterval(t); }, 500); });
})();
