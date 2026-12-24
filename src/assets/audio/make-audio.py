#!/usr/bin/env python3
"""Rebuilds every sound file from the CC0 sources (never runs in the game or the build).
  git clone --depth 1 --filter=blob:none <repo> <SRC>/<folder>   for the folders in R below, then
  python3 make-audio.py <SRC> <OUT>            needs numpy, soundfile and ffmpeg
Clips are cut, layered, levelled (peak 0.7 before mp3, level by ear-weighted RMS) and packed in two sprites:
core.mp3 (loaded first) and more.mp3 (after play starts); sprites.json says where each clip sits."""
import json, subprocess, sys, os
import numpy as np
SR = 44100
SRC, OUT = sys.argv[1], sys.argv[2]
R = {'L': 'lavenderdotpet_cc0-public-domain-sounds', '8': 'zs-8', '9': 'zs-9', '3': 'zs-3', '6': 'zs-6', '10': 'zs-10', 'O': 'oma', 'S': 'SS'}
RUB = 'L:40-cc0-water-splash-slime-sfx/'; WOOD = 'L:100-CC0-wood-metal-SFX/'; CRE = 'L:80-CC0-creature-SFX/'; RPG = 'L:80-CC0-RPG-SFX/'
KR = 'L:kenney_rpgaudio/Audio/'; KI = 'L:kenney_impactsounds/Audio/'; KU = 'L:kenney_interfacesounds/Audio/'; KJ = 'L:kenney_musicjingles/Audio/'
BB = 'L:bb - Smol Mechanisms (May 2021)/'; WH = 'L:Micro Pack - Organic Wooshes/'

def ff(args, data=None): return subprocess.run(['ffmpeg', '-v', 'error', '-y', *args], input=data, capture_output=True, check=True).stdout
def load(ref, sr=SR):
    k, p = ref.split(':', 1)
    y = np.frombuffer(ff(['-i', os.path.join(SRC, R[k], p), '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-']), np.float32).astype(np.float64)
    return y - y.mean()
def band(y, lo=0, hi=1e9, sr=SR):               # smooth FFT band filter
    F = np.fft.rfftfreq(len(y), 1 / sr); S = np.fft.rfft(y)
    g = 1 / (1 + (lo / np.maximum(F, 1)) ** 4) if lo else np.ones_like(F)
    g = g / (1 + (F / hi) ** 4); return np.fft.irfft(S * g, len(y))
def clip(ref, a=0, d=None, rate=1.0, gain=1.0, lo=0, hi=1e9, fin=0.002, fout=0.03, drive=0, mid=0, trim=True):
    y = load(ref)[int(a * SR):]
    if trim:                                     # start on the attack, not on the silence before it
        i = np.argmax(np.abs(y) > np.abs(y).max() * 0.08); y = y[max(0, i - 60):]
    if d: y = y[:int(d * rate * SR)]
    if rate != 1: y = np.interp(np.arange(0, len(y) - 1, rate), np.arange(len(y)), y)
    if lo or hi < 1e9: y = band(y, lo, hi)
    y = y / (np.abs(y).max() + 1e-9)
    if drive: y = np.tanh(y * drive) / np.tanh(drive)  # adds overtones, so phone speakers can carry a low sound
    if mid: y = band(y, 60) * .5 + mid * band(y, 250, 4000); y = y / np.abs(y).max()
    n, m = int(fin * SR), min(len(y), int(fout * SR)); y = y.copy()
    y[:n] *= np.linspace(0, 1, n); y[-m:] *= np.linspace(1, 0, m) ** 1.5
    return y * gain
def mix(*parts):                                 # (offset seconds, clip)
    n = max(int(o * SR) + len(c) for o, c in parts); y = np.zeros(n)
    for o, c in parts: y[int(o * SR):int(o * SR) + len(c)] += c
    return y
def loud(y):                                     # RMS of the loudest 100 ms, bass and hiss count less
    z = band(y, 300, 7000); w = int(0.1 * SR)
    if len(z) < w: z = np.pad(z, (0, w - len(z)))
    e = np.convolve(z ** 2, np.ones(w) / w, 'valid'); return np.sqrt(e.max())
def level(y, db):                                # to a loudness; a soft knee keeps the peak under 0.7 (mp3 adds a little)
    y = y * 10 ** (db / 20) / (loud(y) + 1e-9); p = np.abs(y)
    k = 0.45; over = p > k; y[over] = np.sign(y[over]) * (k + (0.7 - k) * np.tanh((p[over] - k) / (0.7 - k)))
    return y
def loop(y, x=0.4):                              # crossfade the end into the start: a seamless loop
    n = int(x * SR); a = np.linspace(0, np.pi / 2, n); h = y[:-n].copy()
    h[:n] = h[:n] * np.sin(a) + y[-n:] * np.cos(a); return h

SP = load(WOOD + 'wood_squeak_01.ogg')  # fail early if the sources are missing
CORE = {
  'tick':    (-20, lambda: clip(KU + 'select_002.ogg', d=.08)),       # sharp start: also calibrates the decoder
  'button':  (-18, lambda: mix((0, clip(KI + 'impactWood_light_000.ogg', d=.12, rate=1.5)), (0, clip(KU + 'click_001.ogg', d=.09, gain=.5)))),
  'cast1':   (-17, lambda: clip(WH + 'Twirl Smol 3.wav', a=.15, d=.55, lo=200, fin=.04, fout=.2)),
  'cast2':   (-17, lambda: clip(WH + 'Twirl Smol 4.wav', a=.1, d=.6, lo=200, fin=.04, fout=.2)),
  'plop1':   (-15, lambda: mix((0, clip(RUB + 'splash_10.ogg')), (.03, clip(RUB + 'bubble_02.ogg', gain=.8)))),
  'plop2':   (-15, lambda: mix((0, clip(RUB + 'bubble_01.ogg', d=.45)), (.02, clip(RUB + 'splash_02.ogg', gain=.4)))),
  'nibble1': (-21, lambda: clip(RUB + 'splash_09.ogg', d=.16)),
  'nibble2': (-21, lambda: clip(RUB + 'bubble_02.ogg', rate=1.5, d=.2)),
  'bite':    (-10, lambda: mix((0, clip(RUB + 'splash_08.ogg')), (0, clip(WOOD + 'wood_hammer_01.ogg', d=.25, gain=.8)), (.02, clip(KI + 'impactBell_heavy_000.ogg', rate=2.4, d=.4, gain=.55, fout=.2)), (.17, clip(KI + 'impactBell_heavy_000.ogg', rate=2.4, d=.45, gain=.45, fout=.3)))),
  'hook':    (-14, lambda: mix((0, clip(KR + 'metalLatch.ogg', gain=.6)), (0, clip(BB + 'Ratchet Harsh 1.wav', d=.16, gain=.7)), (.03, clip(WH + 'Swish 2.wav', d=.2, gain=.7)))),
  'reel':    (-20, lambda: loop(clip('10:fisheefects/reel.wav', a=2, d=2.0, lo=250, trim=False, fin=.001, fout=.001), .3)),
  'creak1':  (-17, lambda: clip(KR + 'creak1.ogg', a=.1, d=.5)),
  'creak2':  (-17, lambda: clip(KR + 'creak3.ogg', d=.3)),
  'creak3':  (-17, lambda: clip(WOOD + 'wood_squeak_01.ogg', d=.36, lo=200)),
  'snap':    (-9,  lambda: mix((0, clip(WOOD + 'wood_cracking_04.ogg')), (0, clip(KU + 'pluck_001.ogg', rate=.6, gain=.9)), (.03, clip(WH + 'Swish 6.wav', d=.25, rate=.8, gain=.8)), (.16, clip(RUB + 'splash_13.ogg', gain=.35)))),
  'lost':    (-17, lambda: clip(KJ + 'Pizzicato jingles/jingles_PIZZI07.ogg', d=1.1, fout=.3)),
  'splashS': (-17, lambda: clip(RUB + 'splash_02.ogg')),
  'splashM': (-13, lambda: mix((0, clip(RUB + 'splash_13.ogg')), (.05, clip(RUB + 'splash_11.ogg', gain=.6)))),
  'chomp1':  (-10, lambda: mix((0, clip('3:crunchy-bite/crunchybite_0.ogg')), (0, clip(KI + 'impactPunch_heavy_000.ogg', d=.4, gain=.7, drive=3, mid=2)), (.05, clip(RUB + 'splash_08.ogg', gain=.6)))),
  'heart':   (-14, lambda: mix((0, clip(KI + 'impactSoft_heavy_000.ogg', d=.2, drive=6, mid=4)), (.17, clip(KI + 'impactSoft_heavy_001.ogg', d=.25, rate=.88, gain=.7, drive=6, mid=4)))),
  'coin1':   (-18, lambda: clip('9:12-coin-sound-effects/coins_-_starninjas/coin.7.ogg', d=.22, hi=6500)),
  'coin2':   (-18, lambda: clip('9:12-coin-sound-effects/coins_-_starninjas/coin.1.ogg', d=.25, hi=6500)),
  'catch':   (-15, lambda: clip(KJ + 'Steel jingles/jingles_STEEL10.ogg', d=.95, fout=.2)),
  'slam':    (-10, lambda: mix((0, clip(WOOD + 'wood_slam_02.ogg')), (0, clip(KI + 'impactPunch_heavy_001.ogg', gain=.8, drive=3, mid=2)), (0, clip(KI + 'impactBell_heavy_001.ogg', d=.7, rate=1.5, gain=.45, fout=.4)))),
  'perfect': (-19, lambda: mix((0, clip(KU + 'glass_001.ogg')), (.08, clip(KU + 'glass_001.ogg', rate=1.5, gain=.8)))),
}
MORE = {
  'roar':    (-9,  lambda: clip('9:cc0-deep-monster-roar/monster_roar.wav', d=3.4, lo=60, fout=1.2, drive=2.5, mid=2)),
  'growl':   (-13, lambda: clip(CRE + 'monster_07.ogg', d=1.3, rate=.8, lo=50, fout=.4, drive=4, mid=4)),
  'rumble':  (-19, lambda: loop(clip('6:underwater-or-space-engine-rumble/underwater_or_space_engine_0.ogg', a=20, d=4.6, lo=45, hi=900, drive=6, mid=4, trim=False), .6)),
  'chomp2':  (-9,  lambda: mix((0, clip('9:7-eating-crunches/crunch_-_tito/crunch.2.ogg', rate=.75, d=.6)), (0, clip(KI + 'impactPunch_heavy_002.ogg', gain=.9, drive=3, mid=2)), (.04, clip(RUB + 'splash_07.ogg', gain=.7)))),
  'chomp3':  (-7,  lambda: mix((0, clip('8:monster-ripping-into-fish/monstereatingfish_0.mp3', d=.9, rate=.85, gain=.9)), (0, clip('9:7-eating-crunches/crunch_-_tito/crunch.1.ogg', rate=.6, d=.7)), (0, clip(KI + 'impactPunch_heavy_003.ogg', rate=.8, drive=4, mid=3)), (.05, clip('9:battle-at-sea/cannon_miss_1.ogg', d=1.2, gain=.8, fout=.5)))),
  'splashL': (-10, lambda: mix((0, clip('9:battle-at-sea/cannon_miss_1.ogg', fout=.4)), (.1, clip(RUB + 'splash_07.ogg', gain=.5)))),
  'coins':   (-14, lambda: mix((0, clip(KR + 'handleCoins.ogg', hi=6500)), (.05, clip(RPG + 'item_coins_02.ogg', gain=.7)))),
  'buy':     (-13, lambda: mix((0, clip(KR + 'bookPlace2.ogg', gain=.7)), (.06, clip(RPG + 'item_coins_03.ogg', gain=.8)), (.16, clip(KJ + 'Steel jingles/jingles_STEEL08.ogg', d=.7, gain=.6, fout=.3)))),
  'hammer1': (-16, lambda: clip(WOOD + 'wood_hammer_01.ogg')),
  'hammer2': (-16, lambda: mix((0, clip(WOOD + 'hammer_04.ogg', gain=.6)), (0, clip(KI + 'impactPlank_medium_001.ogg', d=.3)))),
  'built':   (-13, lambda: mix((0, clip(WOOD + 'wood_slam_02.ogg', gain=.8)), (.2, clip(KJ + 'Steel jingles/jingles_STEEL02.ogg', fout=.3)))),
  'stamp':   (-13, lambda: mix((0, clip(KR + 'bookPlace3.ogg')), (0, clip(KI + 'impactPunch_heavy_004.ogg', d=.3, gain=.6, drive=3, mid=2)))),
  'open':    (-19, lambda: mix((0, clip(KR + 'cloth1.ogg', d=.3)), (.03, clip(KI + 'impactWood_light_002.ogg', d=.12, gain=.5)))),
  'chest':   (-14, lambda: mix((0, clip(KR + 'doorOpen_1.ogg', d=.7)), (.1, clip(KR + 'creak2.ogg', gain=.6)))),
  'fanfare1': (-14, lambda: clip(KJ + 'Steel jingles/jingles_STEEL02.ogg', fout=.3)),
  'fanfare2': (-12, lambda: mix((0, clip(KJ + 'Steel jingles/jingles_STEEL02.ogg', fout=.3)), (.95, clip(KJ + 'Steel jingles/jingles_STEEL10.ogg', rate=1.335, fout=.3)), (.95, clip(KR + 'handleCoins.ogg', gain=.35, hi=6500)))),
  'swell':   (-15, lambda: clip('O:sounds/waves.ogg', a=130.4, d=1.8, lo=120, fin=.9, fout=.6, trim=False)),
  'note':    (-15, lambda: clip(KJ + 'Steel jingles/jingles_STEEL08.ogg', d=.34, fout=.26)),   # one steel drum hit (E4): risers and count-ups are played from it
  'sparkle': (-20, lambda: mix(*[(i * .055, clip(KU + 'glass_004.ogg', rate=r, d=.5, gain=g, hi=7000, fout=.35)) for i, (r, g) in enumerate([(.36, 1), (.43, .8), (.48, .7), (.54, .6), (.64, .5), (.72, .4)])])),
  'gust':    (-15, lambda: clip('9:battle-at-sea/cannon_miss_1.ogg', d=1.5, lo=150, hi=5000, fout=.3)[::-1].copy()),   # a splash played backwards: the breath before the bang
  'hint':    (-22, lambda: clip(KJ + 'Pizzicato jingles/jingles_PIZZI08.ogg', d=.5)),
}
GAP = 0.09
def pack(name, table, kbps):
    y, at, out = [np.zeros(int(GAP * SR))], GAP, {}
    for k, (db, make) in table.items():
        c = level(make(), db); wrap = k in ('reel', 'rumble')
        if wrap: n = int(.06 * SR); c2 = np.concatenate([c[-n:], c, c[:n]]); start = at + n / SR   # neighbours of a loop are itself
        else: c2, start = c, at
        out[k] = [round(start, 4), round(len(c) / SR, 4)] + ([1] if wrap else [])
        y += [c2, np.zeros(int(GAP * SR))]; at += (len(c2) + int(GAP * SR)) / SR
    y = np.concatenate(y); save(name, y, SR, kbps); return out
def save(name, y, sr, kbps):
    ff(['-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-ar', str(sr), '-id3v2_version', '0', '-map_metadata', '-1', os.path.join(OUT, name + '.mp3')], y.astype(np.float32).tobytes())
    print(name, f'{len(y) / sr:.2f}s peak {np.abs(y).max():.2f}', os.path.getsize(os.path.join(OUT, name + '.mp3')))
def lufs(y, sr, target, ceil=.8):
    t = subprocess.run(['ffmpeg', '-hide_banner', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', '-af', 'ebur128', '-f', 'null', '-'], input=y.astype(np.float32).tobytes(), capture_output=True).stderr.decode()
    i = float(t.split('Integrated loudness:')[1].split('I:')[1].split('LUFS')[0]); g = 10 ** ((target - i) / 20)
    g = min(g, ceil / np.abs(y).max()); print(f'   was {i} LUFS, gain {g:.2f}'); return y * g
PAD = 0.25  # music loops carry their own neighbours, so the loop has no gap whatever the decoder adds
def song(name, ref, dur, target, kbps, sr=32000, a=0, cross=0):
    y = load(ref, sr)[int(a * sr):]; n = int(round(dur * sr))
    if cross:
        m = int(cross * sr); w = np.linspace(0, np.pi / 2, m); h = y[:n].copy(); h[:m] = h[:m] * np.sin(w) + y[n:n + m] * np.cos(w); y = h
    y = y[:n]; y = np.pad(y, (0, n - len(y))); y = lufs(y, sr, target); p = int(PAD * sr)
    save(name, np.concatenate([y[-p:], y, y[:p]]), sr, kbps); return [PAD, dur]

K = 'S:freemusicarchive.org/Komiku - '
only = sys.argv[3:]
idx = {'core': pack('core', CORE, 80), 'more': pack('more', MORE, 64)}
idx['loops'] = {
  'sea': song('sea', 'O:sounds/waves.ogg', 28, -23, 48, a=60, cross=3),
  'explore': song('explore', K + 'Paddle Boat.mp3', 54.857143, -19, 64),
  'calm': song('fight-low', K + 'Cliff Road Chill.mp3', 88, -19, 56),
  'hot': song('fight-high', K + 'Cliff Road Fight.mp3', 88, -18, 56),
}
json.dump(idx, open(os.path.join(OUT, 'sprites.json'), 'w'), separators=(',', ':'))
print('total', sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT) if f.endswith('.mp3')))
