"""Every sound here is made from numbers, so it is ours: no licence, no claims.
mix(dir): voice24.wav + cues.json (from the page) -> mix.wav"""
import json, sys, subprocess, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve
SR = 48000; R = np.random.default_rng(7)
T = lambda d: np.arange(int(d * SR)) / SR
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], 'band', fs=SR, output='sos'), x)
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def noise(d): return R.standard_normal(int(d * SR))
def norm(x, p=.9): return x * p / (np.abs(x).max() + 1e-9)
def sweep(f0, f1, d, c=1.): t = T(d); f = f1 + (f0 - f1) * np.exp(-t * c / d * 5); return np.sin(2 * np.pi * np.cumsum(f) / SR)
def moving(x, f0, f1, q=.5):
    n = len(x); out = np.zeros(n); B = 40; h = n // B + 1; w = np.hanning(2 * h)     # band that slides through noise
    for i in range(B + 1):
        a = max(0, i * h - h); b = min(n, i * h + h)
        if b - a < 64: continue
        f = f0 * (f1 / f0) ** (i / B); s = bp(x[a:b], max(30, f * (1 - q)), min(22000, f * (1 + q))); out[a:b] += s * w[a - (i * h - h):a - (i * h - h) + b - a]
    return out
def verb(x, d=1.1, wet=.25, f=6000):
    ir = lp(noise(d), f) * np.exp(-T(d) * 5 / d); ir /= np.sqrt((ir ** 2).sum()); y = np.zeros(len(x) + len(ir)); y[:len(x)] = x; y[:len(x) + len(ir) - 1] += wet * fftconvolve(x, ir); return y
def st(l, r=None): return np.stack([l, l if r is None else r], 1)
def whoosh(d=.45, f0=300, f1=5200):
    t = T(d); e = np.sin(np.pi * np.clip(t / d, 0, 1)) ** 2.2; e *= np.where(t < d * .62, 1, np.exp(-(t - d * .62) * 9)); a = moving(noise(d), f0, f1) * e; b = moving(noise(d), f0 * 1.1, f1 * .9) * e; g = np.linspace(0, 1, len(t)); return norm(st(a * (1 - g * .7), b * (.3 + g * .7)), .8)
def hit(d=1.2):
    t = T(d); s = sweep(150, 38, d, 5) * np.exp(-t * 5.5); c = hp(noise(d), 1800) * np.exp(-t * 60) * .5; m = bp(noise(d), 200, 1400) * np.exp(-t * 26) * .7; return st(norm(np.tanh((s * 1.7 + c + m) * 1.5), .98))
def sub(d=1.5): t = T(d); return st(norm(sweep(95, 26, d, 2.2) * np.exp(-t * 2.4), .95))
def riser(d=1.4):
    t = T(d); e = (t / d) ** 2.4; a = moving(noise(d), 300, 9000, .35) * e; s = np.sin(2 * np.pi * np.cumsum(110 * 2 ** (t / d * 2.2)) / SR) * e * .22; return norm(st(a + s, moving(noise(d), 320, 8600, .35) * e + s), .7)
def card(d=.09): t = T(d); a = bp(noise(d), 1400 + R.random() * 1500, 7000 + R.random() * 3000) * (np.exp(-t * 55) + .5 * np.exp(-((t - .03) / .006) ** 2)); return norm(a, .8)
def cards(d=1., n=38, curve='mid'):
    y = np.zeros((int((d + .2) * SR), 2))
    for i in range(n):
        u = R.beta(2.2, 2.2) if curve == 'mid' else R.random() ** (.5 if curve == 'up' else 1.7); c = card(.05 + R.random() * .07) * (.35 + .65 * R.random()); p = int(u * d * SR); g = R.random(); y[p:p + len(c), 0] += c * (1 - g * .8); y[p:p + len(c), 1] += c * (.2 + g * .8)
    return norm(y, .75)
def glass(d=1.5, n=46):
    y = np.zeros((int((d + .6) * SR), 2)); t = T(.6)
    for i in range(n):
        u = R.random() ** 2.6 * d * .8; f = 1900 + R.random() ** 1.6 * 8500; k = 9 + R.random() * 34; s = (np.sin(2 * np.pi * f * t) + .5 * np.sin(2 * np.pi * f * 1.52 * t) + .3 * np.sin(2 * np.pi * f * 2.31 * t)) * np.exp(-t * k) * (.2 + .8 * R.random()) * (1 - u / d * .7); p = int(u * SR); g = R.random(); y[p:p + len(s), 0] += s * (1 - g); y[p:p + len(s), 1] += s * g
    c = hp(noise(.5), 2600) * np.exp(-T(.5) * 14); y[:len(c)] += (c * 1.6)[:, None]; return norm(y, .85)
def ping(f=1318, d=1.4, b=(1, .55, .3, .16), r=(1, 2.01, 3.02, 5.1)): t = T(d); return norm(sum(a * np.sin(2 * np.pi * f * k * t) * np.exp(-t * (3 + 3.2 * i)) for i, (a, k) in enumerate(zip(b, r))), .6)
def coin(): y = np.zeros(int(1.3 * SR)); a = ping(1568, 1.1); b = ping(2093, 1.1); y[:len(a)] += a * .7; p = int(.07 * SR); y[p:p + len(b)] += b; return st(norm(y, .7))
def star(i=0): return st(ping([784, 880, 988, 1175, 1318, 1568][int(i) % 6], 1.0))
def tap(): return st(ping(2637, .7, (1, .6, .4, .2), (1, 1.52, 2.73, 4.1)) * .8)
def pop(): t = T(.12); return st(norm(sweep(260, 900, .12, 1.2) * np.sin(np.pi * np.clip(t / .11, 0, 1)) * np.exp(-t * 14), .7))
def tick(): t = T(.04); return st(norm(bp(noise(.04), 2500, 9000) * np.exp(-t * 160) + .4 * np.sin(2 * np.pi * 1900 * t) * np.exp(-t * 130), .6))
def key(): t = T(.07); return st(norm(bp(noise(.07), 1500 + R.random() * 800, 5200) * np.exp(-t * 90) + .5 * np.sin(2 * np.pi * (170 + R.random() * 40) * t) * np.exp(-t * 70), .6))
def stamp(): d = .5; t = T(d); return st(norm(np.tanh((np.sin(2 * np.pi * 78 * t) * np.exp(-t * 17) * 1.3 + bp(noise(d), 300, 2600) * np.exp(-t * 48)) * 2), .95))
def rip(d=.55): t = T(d); g = (R.random(len(t)) > .965).astype(float); a = bp(noise(d) * (.35 + lp(g, 900) * 22), 900, 9500) * np.sin(np.pi * np.clip(t / d, 0, 1)) ** .5; return norm(st(a, np.roll(a, 130)), .8)
def glitch(): d = .24; y = noise(d); n = int(.012 * SR); y = np.repeat(y[::n], n)[:int(d * SR)] * (np.sin(2 * np.pi * 34 * T(d)) > 0); return st(norm(bp(y, 200, 9000), .5))
def shimmer(d=1.6):
    y = np.zeros((int((d + 1) * SR), 2))
    for i in range(26): f = [2093, 2349, 2637, 3136, 3520, 4186][R.integers(6)]; s = ping(f, .8) * (.15 + .5 * R.random()); p = int(R.random() ** 1.3 * d * SR); g = R.random(); y[p:p + len(s), 0] += s * (1 - g); y[p:p + len(s), 1] += s * g
    return norm(y, .5)
def empty(d=1.1): t = T(d); return st(norm(lp(noise(d), 500) * np.exp(-t * 3) * .5 + np.sin(2 * np.pi * 220 * 2 ** (-t * 1.1) * t) * np.exp(-t * 4), .5))
S = {k: v for k, v in globals().items() if callable(v) and k in 'whoosh hit sub riser cards glass coin star tap pop tick key stamp rip glitch shimmer empty'.split()}

def beat(dur, bpm, prog, drops=(), breaks=(), seed=3, style='bounce'):
    """our own backing track. drops = seconds where the drums are full; breaks = (from, to) without drums"""
    r = np.random.default_rng(seed); n = int((dur + 2) * SR); K = np.zeros(n); D = np.zeros((n, 2)); M = np.zeros((n, 2)); b = 60 / bpm; off = (drops[0] % (b * 4)) if drops else 0
    put = lambda Y, x, at, g=1: Y.__setitem__(slice(int(at * SR), int(at * SR) + len(x[:n - int(at * SR)])), Y[int(at * SR):int(at * SR) + len(x[:n - int(at * SR)])] + g * x[:n - int(at * SR)]) if 0 <= at < dur + 1 else None
    t = T(.34); kick = np.tanh((sweep(170, 46, .34, 6) * np.exp(-t * 9)) * 2.2); tc = T(.22); clap = bp(r.standard_normal(len(tc)), 900, 6500) * (np.exp(-tc * 26) + .7 * np.exp(-((tc - .012) / .004) ** 2)); th = T(.05); hat = hp(r.standard_normal(len(th)), 8000) * np.exp(-th * 95); to = T(.2); oh = hp(r.standard_normal(len(to)), 7500) * np.exp(-to * 20)
    quiet = lambda x: any(a <= x < c for a, c in breaks)
    B = int(dur / b) + 5
    for i in range(-4, B):
        x = off + i * b
        if x < 0 or (drops and x < drops[0] - .01): intro = True
        else: intro = False
        if not quiet(x):
            if not intro: put(K, kick, x); [put(K, kick, x + b * .75, .7)] if i % 4 == 2 else None
            if not intro and i % 2: put(D, st(clap, np.roll(clap, 200)), x, .55)
            for q in (0, .5) if intro else (0, .25, .5, .75): put(D, st(hat * (1 - .3 * (q == .25)), hat * .8), x + b * (q + (.04 if q in (.25, .75) else 0)), .16 if q else .1)
            if not intro: put(D, st(oh), x + b * .5, .14)
    for bar in range(-1, B // 4 + 1):
        x = off + bar * 4 * b; ch = prog[bar % len(prog)]
        for s in range(8):                                               # plucked chord, off the beat
            at = x + s * b * .5 + (b * .25 if s % 2 else 0); d = .3; tt = T(d)
            for j, m in enumerate(ch[1:]): f = 440 * 2 ** ((m - 69) / 12); w = sum(np.sin(2 * np.pi * f * h * tt * (1 + .001 * j)) / h for h in range(1, 7)); put(M, st(w * np.exp(-tt * 15) * (.6 + .4 * (j % 2)), w * np.exp(-tt * 15) * (1 - .4 * (j % 2))), at, .055 if s % 2 else .075)
        d = 4 * b; tt = T(d); root = 440 * 2 ** ((ch[0] - 69) / 12)
        if not quiet(x + .01) and (not drops or x >= drops[0] - .01):
            for s, l in ((0, .7), (1.5, .4), (2.5, .45), (3.25, .3)): tb = T(l * b * 1.2); f = root; put(M, st(np.tanh((np.sin(2 * np.pi * f * tb) + .35 * np.sin(4 * np.pi * f * tb)) * 1.6) * np.minimum(1, tb * 200) * np.exp(-tb * 2.2) * np.clip((l * b * 1.2 - tb) * 60, 0, 1)), x + s * b, .32)
        pad = sum(np.sin(2 * np.pi * 440 * 2 ** ((m - 69) / 12) * tt + r.random() * 6) for m in ch[1:]) * np.minimum(1, tt * 3) * np.clip((d - tt) * 4, 0, 1); put(M, st(lp(pad, 1800), lp(np.roll(pad, 300), 1800)), x, .03)
    duck = np.ones(n); e = 1 - .65 * np.exp(-T(.3) * 13)
    for i in range(-4, B):
        x = off + i * b
        if x >= (drops[0] - .01 if drops else 0) and not quiet(x): p = int(x * SR); duck[p:p + len(e)] = np.minimum(duck[p:p + len(e)], e[:max(0, n - p)])
    return (st(K * .85) + D + M * duck[:, None])[:n]

def mix(d):
    c = json.load(open(d + '/cues.json')); dur = c['dur']; n = int(dur * SR); v, sr = sf.read(d + '/voice24.wav')
    from scipy.signal import resample_poly
    v = resample_poly(v, SR, sr); v = hp(v, 85); v = v + .22 * hp(v, 3500); e = np.sqrt(lp(v ** 2, 9).clip(1e-9)); v = v * np.minimum(1, (.12 / e.clip(.02)) ** .38); V = np.zeros(n); at = int(c.get('voice', 0) * SR); V[at:at + len(v)] = v[:n - at]; V = norm(V, .8)
    FX = np.zeros((n + 4 * SR, 2)); marks = {}
    for t, name, g, *a in c['cues']:
        x = S[name](*a); lead = {'riser': len(x), 'whoosh': int(len(x) * .55)}.get(name, 0); p = max(0, int(t * SR) - lead); x = x[max(0, lead - int(t * SR)):] ; x = x[:len(FX) - p]; FX[p:p + len(x)] += x * g
    FX = np.stack([verb(FX[:, i], 1.0, .10)[:n] for i in (0, 1)], 1)
    m = c['music']; B = beat(dur, m['bpm'], m['prog'], m.get('drops', ()), [tuple(x) for x in m.get('breaks', ())], m.get('seed', 3))[:n]; B = norm(B, .8)
    env = np.sqrt(lp(V ** 2, 5).clip(0)); duck = 1 / (1 + env * 9); duck = duck[:, None]
    Y = st(V) * 1.22 + FX * .43 * (.45 + .55 * duck) + B * m.get('gain', .42) * .72 * (.3 + .7 * duck); f = int(.35 * SR); Y[-f:] *= np.linspace(1, 0, f)[:, None]
    q = np.abs(V) > .05; R0 = Y.mean(1) - 1.22 * V; print('voice over the rest: %.1f dB' % (10 * np.log10((1.49 * V[q] ** 2).mean() / (R0[q] ** 2).mean())))
    Y = np.tanh(Y * 1.05); sf.write(d + '/mix_raw.wav', Y, SR)
    subprocess.run(['ffmpeg', '-nostdin', '-y', '-v', 'error', '-i', d + '/mix_raw.wav', '-af', 'loudnorm=I=-14:TP=-1.2:LRA=9', '-ar', '48000', d + '/mix.wav'], check=True); print('mix', round(dur, 2), 's', len(c['cues']), 'cues')
if __name__ == '__main__': mix(sys.argv[1])
