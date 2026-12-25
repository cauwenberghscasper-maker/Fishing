// Adaptive quality. Steps down bloom → shadows → resolution when frames are slow,
// and climbs back carefully when there is headroom. Phones start on medium, PCs on high.
// `?quality=high|medium|low|lowest` pins a level (screenshots, testing).
// pixelRatio caps the pixels drawn: the water shader is the cost. smooth takes the stairs off the edges.
// (Until 25 Dec phones got 1.3 and no smoothing: it looked cheap. A phone that cannot follow steps down in a few seconds.)
export const QUALITY_LEVELS = [
  { name: 'lowest', bloom: false, shadows: false, shadowMap: 1024, pixelRatio: 0.7, smooth: false },
  { name: 'low', bloom: false, shadows: false, shadowMap: 1024, pixelRatio: 1.15, smooth: true },
  { name: 'medium', bloom: false, shadows: true, shadowMap: 1024, pixelRatio: 1.75, smooth: true },
  { name: 'high', bloom: true, shadows: true, shadowMap: 2048, pixelRatio: 2.2, smooth: true },
];

const MAX_FRAME_MS = 27;  // slower than ~37 fps on average: step down (the goal is a steady 30)
const FAST_FRAME_MS = 15; // this quick for a while: try one step up

const isPhone = () => matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 600;

export function createQuality({ pipeline, onChange }) {
  const pinnedName = new URLSearchParams(location.search).get('quality');
  const pinnedIndex = QUALITY_LEVELS.findIndex((q) => q.name === pinnedName);
  let level = pinnedIndex >= 0 ? pinnedIndex : isPhone() ? 2 : QUALITY_LEVELS.length - 1;
  let pinned = pinnedIndex >= 0;

  let windowTime = 0;
  let windowFrames = 0;
  let goodStreak = 0;
  let warmup = 2.5; // seconds ignored after start/level change (shader compiles, loading)
  let climbs = 0;

  function apply() {
    const q = QUALITY_LEVELS[level];
    pipeline.setBloom(q.bloom);
    pipeline.setShadows(q.shadows, q.shadowMap);
    pipeline.setSmooth(q.smooth);
    pipeline.setMaxPixelRatio(q.pixelRatio);
    onChange?.(q);
  }

  function setLevel(next) {
    next = Math.max(0, Math.min(QUALITY_LEVELS.length - 1, next));
    if (next === level) return;
    level = next;
    windowTime = windowFrames = goodStreak = 0;
    warmup = 2;
    apply();
  }

  apply();

  return {
    get level() { return QUALITY_LEVELS[level]; },
    pin(name) {
      const i = QUALITY_LEVELS.findIndex((q) => q.name === name);
      if (i < 0) { pinned = false; return; }
      pinned = true;
      setLevel(i);
    },
    /** Frames during loading or a cut scene say nothing about the phone: do not count them. */
    hold(seconds) { warmup = Math.max(warmup, seconds); },
    update(realDt) {
      if (pinned || document.hidden) return;
      if (warmup > 0) { warmup -= realDt; return; }
      windowTime += realDt;
      windowFrames++;
      if (windowTime < 2) return;
      const avgMs = (windowTime / windowFrames) * 1000;
      windowTime = windowFrames = 0;
      if (avgMs > MAX_FRAME_MS && level > 0) {
        setLevel(level - 1);
        goodStreak = 0;
      } else if (avgMs < FAST_FRAME_MS) {
        goodStreak++;
        // Climbing back is slower each time so a borderline device does not oscillate.
        if (goodStreak >= 4 + climbs * 4 && level < QUALITY_LEVELS.length - 1) {
          climbs++;
          setLevel(level + 1);
        }
      } else {
        goodStreak = 0;
      }
    },
  };
}
