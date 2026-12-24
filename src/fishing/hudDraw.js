// The overlay canvas of the fishing HUD: joystick, aim band and readout, hot spot arrows, the bite ring
// and the cues of the special moves, drawn at the fish. DOM parts live in hud.js and fightHud.js.
export function createOverlay({ canvas, root, theme: readTheme, img, buttonCentre }) {
  const g = canvas.getContext('2d');
  let theme = readTheme();
  let dpr = 1;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(root.clientWidth * dpr);
    canvas.height = Math.round(root.clientHeight * dpr);
  }
  window.addEventListener('resize', resize);
  resize();

  // --- drawing helpers -------------------------------------------------------------------
  const THREE_clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  function ring(x, y, r, color, width = 2, alpha = 1) {
    g.globalAlpha = alpha;
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.stroke();
    g.globalAlpha = 1;
  }

  function ticks(x, y, r, n, len, color, width = 2) {
    g.strokeStyle = color;
    g.lineWidth = width;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const l = i % (n / 4) === 0 ? len * 1.7 : len;
      g.beginPath();
      g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      g.lineTo(x + Math.cos(a) * (r + l), y + Math.sin(a) * (r + l));
      g.stroke();
    }
  }

  function label(text, x, y, { size = 15, color = theme.paper, font = theme.fontDisplay, align = 'center', alpha = 1 } = {}) {
    g.globalAlpha = alpha;
    g.font = `${size}px ${font}`;
    g.textAlign = align;
    g.textBaseline = 'middle';
    g.lineWidth = 4;
    g.strokeStyle = 'rgba(6, 22, 24, 0.75)';
    g.strokeText(text, x, y);
    g.fillStyle = color;
    g.fillText(text, x, y);
    g.globalAlpha = 1;
  }

  /** Called every frame with what to show. */
  function draw(frame) {
    theme = readTheme();
    if (canvas.width !== Math.round(root.clientWidth * dpr)) resize();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    // Fight minigames (minigames.js), drawn at the fish.
    const mg = frame.minigame;
    if (mg && mg.fish) {
      const { x, y } = mg.fish;
      if (mg.snag) {
        // A row of arrows to swipe, the current one big and gold with its time running out.
        const n = mg.snag.arrows.length, gap = 46;
        const ang = { up: -Math.PI / 2, down: Math.PI / 2, left: Math.PI, right: 0 };
        for (let i = 0; i < n; i++) {
          const ax = x + (i - (n - 1) / 2) * gap, ay = y - 70;
          const done = i < mg.snag.i, cur = i === mg.snag.i;
          g.save();
          g.translate(ax, ay);
          g.globalAlpha = done ? 0.35 : 1;
          g.fillStyle = 'rgba(6, 22, 24, 0.72)';
          g.beginPath(); g.arc(0, 0, cur ? 20 : 15, 0, Math.PI * 2); g.fill();
          if (cur) { g.strokeStyle = theme.gold; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 20, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, mg.snag.k)); g.stroke(); }
          g.rotate(ang[mg.snag.arrows[i]]);
          g.fillStyle = done ? theme.glow : cur ? theme.gold : theme.paper;
          const s = cur ? 1.25 : 0.9;
          g.beginPath(); g.moveTo(11 * s, 0); g.lineTo(-5 * s, -9 * s); g.lineTo(-1 * s, 0); g.lineTo(-5 * s, 9 * s); g.closePath(); g.fill();
          g.restore();
        }
        g.globalAlpha = 1;
        label('Swipe!', x, y - 104, { size: 16, color: theme.gold });
      }
      if (mg.pump) {
        // A ring closing on the fish each beat; dots for hits.
        const r = 18 + 50 * Math.max(0, 1 - mg.pump.k);
        ring(x, y, 18, theme.gold, 4, 0.9);
        if (mg.pump.k <= 1.15) ring(x, y, r, theme.paper, 3, 0.85);
        for (let i = 0; i < mg.pump.beats; i++) ring(x + (i - (mg.pump.beats - 1) / 2) * 20, y + 44, 6, i < mg.pump.hits ? theme.gold : theme.paper, i < mg.pump.beat ? 6 : 2, 0.9);
        label('Pump!', x, y - 80, { size: 16, color: theme.gold });
      }
      if (mg.hold) {
        // A brass bar: keep the marker in the gold middle; the fill shows how long you've held it.
        const W = 180, bx = x - W / 2, by = y - 74;
        g.fillStyle = 'rgba(6, 22, 24, 0.75)'; g.fillRect(bx - 4, by - 10, W + 8, 20);
        g.fillStyle = theme.gold; g.globalAlpha = 0.55;
        g.fillRect(x - (mg.hold.zone * W) / 2, by - 8, mg.hold.zone * W, 16);
        g.globalAlpha = 1;
        g.fillStyle = theme.glow; g.fillRect(bx, by + 12, W * Math.min(1, mg.hold.fill), 4);
        const mx = x + Math.max(-1, Math.min(1, mg.hold.m)) * (W / 2);
        g.fillStyle = theme.paper; g.beginPath(); g.moveTo(mx, by - 12); g.lineTo(mx - 7, by - 22); g.lineTo(mx + 7, by - 22); g.closePath(); g.fill();
        g.fillRect(mx - 1.5, by - 10, 3, 20);
        label('Steer!', x, by - 34, { size: 16, color: theme.gold });
      }
      if (mg.flash) label(mg.flash.text, x, y - 120 - mg.flash.t * 24, { size: 20, color: mg.flash.ok ? theme.gold : theme.danger, alpha: 1 - mg.flash.t / 0.8 });
    }

    // Hot spots (sea.js): on screen a pulsing ring and its name; off screen a brass arrow at the
    // edge pointing the way, so you can go and find the fish.
    if (frame.hotspots) {
      const W = root.clientWidth, H = root.clientHeight, pad = 34;
      const t = performance.now() / 1000;
      for (const s of frame.hotspots) {
        const a = s.fade;
        if (a <= 0.01) continue;
        const on = s.visible && s.x > pad && s.x < W - pad && s.y > pad + 70 && s.y < H - pad - 110;
        if (on) {
          const r = 26 + 8 * Math.sin(t * 3);
          ring(s.x, s.y, r, s.color, 2.5, 0.75 * a);
          ring(s.x, s.y, r * 0.55, s.color, 1.5, 0.45 * a);
          label(s.label, s.x, s.y - r - 12, { size: 14, color: s.color, alpha: a });
        } else {
          // Clamp the direction from the screen centre to the edge (behind the camera: flip).
          let dx = s.x - W / 2, dy = s.y - H / 2;
          if (!s.visible) { dx = -dx; dy = -dy; }
          const k = Math.min((W / 2 - pad) / Math.max(1e-3, Math.abs(dx)), (H / 2 - pad - 90) / Math.max(1e-3, Math.abs(dy)));
          const ex = W / 2 + dx * k, ey = H / 2 + dy * k;
          const ang = Math.atan2(dy, dx);
          g.save();
          g.translate(ex, ey);
          g.rotate(ang);
          g.globalAlpha = 0.92 * a;
          g.fillStyle = 'rgba(6, 22, 24, 0.7)';
          g.beginPath(); g.arc(-6, 0, 17, 0, Math.PI * 2); g.fill();
          g.fillStyle = s.color;
          g.beginPath(); g.moveTo(14, 0); g.lineTo(-2, -9); g.lineTo(2, 0); g.lineTo(-2, 9); g.closePath(); g.fill();
          g.strokeStyle = theme.gold; g.lineWidth = 1.5;
          g.beginPath(); g.arc(-6, 0, 17, 0, Math.PI * 2); g.stroke();
          g.restore();
          g.globalAlpha = 1;
          const lx = THREE_clamp(ex - Math.cos(ang) * 40, 50, W - 50), ly = THREE_clamp(ey - Math.sin(ang) * 34, 90, H - 120);
          label(s.label, lx, ly, { size: 12, color: s.color, alpha: 0.9 * a });
        }
      }
    }

    // Floating joystick: a brass compass bezel with a paper knob.
    const j = frame.joystick;
    if (j && j.active) {
      const R = j.radius;
      g.fillStyle = 'rgba(6, 22, 24, 0.28)';
      g.beginPath(); g.arc(j.ox, j.oy, R + 8, 0, Math.PI * 2); g.fill();
      ring(j.ox, j.oy, R + 8, theme.gold, 2.5, 0.85);
      ticks(j.ox, j.oy, R + 8, 16, 5, theme.gold, 1.5);
      const kx = j.ox + j.vx * R, ky = j.oy + j.vy * R;
      g.fillStyle = theme.paper;
      g.globalAlpha = 0.92;
      g.beginPath(); g.arc(kx, ky, 22, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 1;
      ring(kx, ky, 22, theme.gold, 2);
    }

    // Slingshot band from the fisher to the thumb (it pulls from the fisher: room all round).
    const a = frame.aim;
    if (a) {
      const c = buttonCentre();
      // The band is drawn from where the fisher stands now (the camera may have moved) to the thumb.
      // The band is drawn from where the thumb pressed (the pull's origin), so it always points
      // the way the cast will NOT go, like a real slingshot.
      const o = a.centre ? { x: a.centre.x, y: a.centre.y, r: 26 } : c;
      const px = (a.centre ? a.centre.x : o.x) + a.drag.x, py = (a.centre ? a.centre.y : o.y) + a.drag.y;
      const inDead = !a.hasAim;
      const col = inDead ? theme.danger : theme.paper;
      const nx = -a.drag.y / (a.dragLength || 1), ny = a.drag.x / (a.dragLength || 1);
      g.strokeStyle = col;
      // The band thins and brightens as it stretches: it should feel loaded.
      g.lineWidth = 3.5 - (a.power || 0) * 1.6;
      g.globalAlpha = 0.75 + (a.power || 0) * 0.25;
      for (const s of [-1, 1]) {
        const sx = o.x + nx * o.r * 0.55 * s, sy = o.y + ny * o.r * 0.55 * s;
        if (img.band && !inDead) {
          // Painted rope band stretched from the button to the thumb.
          const len = Math.hypot(px - sx, py - sy);
          g.save();
          g.translate(sx, sy);
          g.rotate(Math.atan2(py - sy, px - sx));
          g.drawImage(img.band, 0, -5 + (a.power || 0) * 1.5, len, 10 - (a.power || 0) * 3);
          g.restore();
        } else {
          g.beginPath();
          g.moveTo(sx, sy);
          g.lineTo(px, py);
          g.stroke();
        }
      }
      g.globalAlpha = 1;
      g.fillStyle = col;
      g.beginPath(); g.arc(px, py, 9, 0, Math.PI * 2); g.fill();
      // Power ring around the button.
      const p = Math.min(1, Math.max(0, a.power || 0));
      g.strokeStyle = theme.gold;
      g.lineWidth = 4;
      g.beginPath();
      g.arc(c.x, c.y, c.r + 9, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2);
      g.stroke();
      if (inDead) {
        ring(o.x, o.y, 26, theme.danger, 1.5, 0.6);
        label((a.moved || 0) > a.deadZone ? 'Release to cancel' : 'Drag to aim', c.x - c.r - 6, c.y - c.r - 24, { size: 14, align: 'right', font: theme.fontBody });
      }
      if (a.reticle && a.hasAim) {
        const txt = a.valid ? `${a.band}  ${a.depth.toFixed(1)} m${a.fish ? `  ·  ${a.fish} fish` : ''}` : 'No water there';
        label(txt, a.reticle.x, a.reticle.y + 44, { size: 15, color: a.valid ? theme.paper : theme.danger, font: theme.fontNum });
        if (a.perfect) {
          if (img.ring) {
            const r = 46;
            g.globalAlpha = 0.95;
            g.drawImage(img.ring, a.reticle.x - r, a.reticle.y - r * 0.62, r * 2, r * 1.24);
            g.globalAlpha = 1;
          }
          label('Perfect', a.reticle.x, a.reticle.y - 46, { size: 16, color: theme.gold });
        }
      }
    }

    // Bite: a pulsing ring over the lure that shrinks with the hook window.
    const b = frame.bite;
    if (b) {
      const k = Math.max(0, b.remaining / b.window);
      ring(b.x, b.y, 18 + 26 * k, theme.gold, 4, 0.95);
      if (img.strike) {
        // Painted "Strike!" splash, punching in as the window opens.
        const w = 120 * (0.9 + 0.25 * Math.min(1, (1 - k) * 4)), h = w * (320 / 768);
        g.drawImage(img.strike, b.x - w / 2, b.y - h - 26, w, h);
      } else label('!', b.x, b.y - 2, { size: 28, color: theme.gold });
    }

    // Fight: which way the fish pulls, and a bow prompt during leaps.
    const f = frame.fight;
    if (f) {
      if (f.fish && f.arrow && Math.abs(f.lateral) > 0.15) {
        const dir = Math.sign(f.lateral);
        const x = f.fish.x + dir * 34, y = f.fish.y;
        g.fillStyle = f.good > 0.05 ? theme.glow : f.good < -0.05 ? theme.danger : theme.paper;
        g.globalAlpha = 0.85;
        g.beginPath();
        g.moveTo(x + dir * 14, y);
        g.lineTo(x - dir * 4, y - 11);
        g.lineTo(x - dir * 4, y + 11);
        g.closePath();
        g.fill();
        g.globalAlpha = 1;
      }
      // Surge (surge.js): a glow ring closes in on the fish; tap as it meets the target ring.
      const sg = frame.surge;
      if (sg && sg.fish) {
        const { x, y } = sg.fish;
        if (sg.running) {
          const pulse = 0.6 + 0.4 * Math.sin(performance.now() / 90);
          ring(x, y, 30, theme.glow, 5, 0.55 + 0.4 * pulse);
          const r = 30 + 110 * Math.max(0, 1 - sg.k);
          if (sg.k <= 1.12) ring(x, y, r, theme.gold, 3 + 3 * sg.k, 0.95);
          for (let i = 0; i < sg.beats; i++) {
            const done = i < sg.beat || (i === sg.beat && sg.flash);
            const cx = x + (i - (sg.beats - 1) / 2) * 22, cy = y + 50;
            ring(cx, cy, 6, i < sg.hits ? theme.glow : theme.paper, done ? 6 : 2, done ? 1 : 0.6);
          }
          label('Surge!', x, y - 58, { size: 18, color: theme.glow });
        }
        if (sg.flash) label(sg.flash.text, x, y - 80 - sg.flash.t * 30, { size: 22, color: sg.flash.ok ? theme.gold : theme.danger, alpha: 1 - sg.flash.t / 0.7 });
      }
      if (f.bowWindow && f.fish) {
        ring(f.fish.x, f.fish.y, 34, theme.gold, 4, 0.95);
        label('Bow!', f.fish.x, f.fish.y - 52, { size: 20, color: theme.gold });
      }
      // Superpower counters (Agent E draws the spectacle; these keep it playable and fair).
      const pw = frame.power;
      if (pw) {
        const c0 = buttonCentre();
        if (pw.phase === 'telegraph') {
          const k = Math.min(1, pw.t / pw.telegraph);
          g.strokeStyle = theme.danger;
          g.lineWidth = 5;
          g.beginPath();
          g.arc(c0.x, c0.y, c0.r + 16, -Math.PI / 2, -Math.PI / 2 + (1 - k) * Math.PI * 2);
          g.stroke();
        }
        for (const sh of pw.shards || []) {
          ring(sh.x, sh.y, 22, sh.broken ? theme.paper : theme.glow, sh.broken ? 1 : 4, sh.broken ? 0.35 : 0.95);
          if (!sh.broken) ticks(sh.x, sh.y, 10, 6, 6, theme.glow, 2);
        }
        for (const b of pw.bombs || []) {
          if (b.landed) continue;
          g.fillStyle = theme.danger;
          g.globalAlpha = 0.18;
          g.beginPath(); g.arc(b.x, b.y, b.r, 0, Math.PI * 2); g.fill();
          g.globalAlpha = 1;
          ring(b.x, b.y, b.r, theme.danger, 3, 0.9);
        }
        for (const v of pw.vines || []) {
          if (v.cut) continue;
          g.strokeStyle = theme.glow;
          g.lineWidth = 4;
          g.beginPath(); g.moveTo(v.x - 14, v.y - 14); g.lineTo(v.x + 14, v.y + 14); g.moveTo(v.x + 14, v.y - 14); g.lineTo(v.x - 14, v.y + 14); g.stroke();
        }
        for (const gl of pw.glyphs || []) {
          ring(gl.x, gl.y, 26, theme.gold, gl.done ? 2 : 4, gl.done ? 0.4 : 0.95);
          ticks(gl.x, gl.y, 26, 8, 6, theme.gold, 2);
        }
        if (pw.beat && pw.phase === 'active') {
          const ph = pw.beat.phase;
          const near = Math.min(ph, 1 - ph) <= pw.beat.window;
          ring(c0.x, c0.y, c0.r + 10 + (1 - ph) * 30, near ? theme.gold : theme.paper, near ? 5 : 2, 0.9);
          label(`${pw.beat.pumps}/${pw.beat.needed}`, c0.x, c0.y - c0.r - 50, { size: 16, color: theme.gold, font: theme.fontNum });
        }
        if (pw.counter === 'step' && pw.heat > 0.02) {
          g.strokeStyle = theme.danger;
          g.lineWidth = 6;
          g.beginPath();
          g.arc(c0.x, c0.y, c0.r + 24, Math.PI * 0.75, Math.PI * 0.75 + Math.min(1, pw.heat) * Math.PI * 1.5);
          g.stroke();
        }
      }

    }
  }

  return { draw };
}
