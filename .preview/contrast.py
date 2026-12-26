"""Finds widget text that is hard to read on its own card, in every look and theme. Text over pictures or gradients is judged by the first solid colour under it."""
import asyncio, os
from playwright.async_api import async_playwright
BASE = f"http://127.0.0.1:{os.environ.get('PORT', '4801')}/store.html?panel=0&delay=0"
JS = """() => {
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgb = c => { cv.clearRect(0,0,1,1); cv.fillStyle = '#000'; cv.fillStyle = c; cv.fillRect(0,0,1,1); const d = cv.getImageData(0,0,1,1).data; return [d[0],d[1],d[2],d[3]/255]; };
  const over = (a, b) => [0,1,2].map(i => a[i]*a[3] + b[i]*(1-a[3])).concat(1);
  const lum = c => { const f = v => (v/=255) <= 0.03928 ? v/12.92 : ((v+0.055)/1.055)**2.4; return 0.2126*f(c[0])+0.7152*f(c[1])+0.0722*f(c[2]); };
  const out = {}; const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const t = walk.currentNode.textContent.trim(), e = walk.currentNode.parentElement; if (!t || !e.closest('.bb, .bb-dialog, .bb-w')) continue;
    const r = e.getBoundingClientRect(), s = getComputedStyle(e); if (r.width < 2 || r.height < 2 || s.visibility === 'hidden' || s.clip !== 'auto' || s.clipPath !== 'none') continue;
    if (s.webkitTextFillColor === 'rgba(0, 0, 0, 0)') continue;
    const layers = []; let fancy = false, alpha = 1;
    for (let p = e; p; p = p.parentElement) { const q = getComputedStyle(p); alpha *= +q.opacity; if (q.backgroundImage !== 'none' && !layers.length) fancy = true; const c = rgb(q.backgroundColor); if (c[3] > 0.02) { layers.push(c); if (c[3] > 0.98) break; } }
    let bg = [255,255,255,1]; layers.reverse().forEach(c => { bg = over(c, bg); });
    const ink = rgb(s.webkitTextFillColor || s.color); ink[3] *= alpha; if (alpha < 0.05) continue; const fg = over(ink, bg);
    const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x), k = (a + 0.05) / (b + 0.05);
    if (k < 3) { const key = (e.className.baseVal ?? e.className ?? '').toString().split(' ')[0] || e.tagName + ' in ' + (e.parentElement.className || '').toString().split(' ')[0]; (out[key] ||= [k.toFixed(1) + (fancy ? '*' : ''), t.slice(0, 30)]); }
  }
  return out; }"""
async def main():
    bad = n = 0
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        c = await b.new_context(viewport={'width': 1280, 'height': 900}, reduced_motion='reduce')
        for page in ('product', 'home', 'reviews'):
            for look in ('glass', 'paper', 'poster', 'clean'):
                for theme in ('light&brainbox-core.floating_tab=true', 'dark&brainbox-core.floating_tab=true', 'warm&plan=pro'):
                    pg = await c.new_page(); await pg.goto(f'{BASE}&page={page}&look={look}&theme={theme}', wait_until='load'); await pg.wait_for_timeout(500)
                    await pg.evaluate("async()=>{for(let y=0;y<document.body.scrollHeight;y+=600){scrollTo(0,y);await new Promise(r=>setTimeout(r,60))}}"); await pg.wait_for_timeout(500)
                    r = await pg.evaluate(JS); n += 1
                    if r: bad += 1; print(page, look, theme.split('&')[0], r, flush=True)
                    await pg.close()
        await b.close()
    print(f'{n} pages checked, {bad} with hard to read text')
asyncio.run(main())
