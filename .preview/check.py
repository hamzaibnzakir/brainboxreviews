"""Walks every store page, look, theme and width. Reports overflow, errors, and anything that breaks the 24x24 px branding rule."""
import asyncio, os, sys
from playwright.async_api import async_playwright
BASE = f"http://127.0.0.1:{os.environ.get('PORT', '4801')}/store.html?panel=0&delay=0"
JS = """() => {
  const seen = [], big = [], vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.opacity !== '0'; };
  document.querySelectorAll('.bb-seal').forEach(e => { let l=1e9,t=1e9,r=-1e9,b=-1e9; const clip = getComputedStyle(e).overflow !== 'visible'; (clip ? [e] : [e, ...e.querySelectorAll('*')]).forEach(x => { const q = x.getBoundingClientRect(); l=Math.min(l,q.left);t=Math.min(t,q.top);r=Math.max(r,q.right);b=Math.max(b,q.bottom); }); seen.push([+(r-l).toFixed(2), +(b-t).toFixed(2)]); if (r-l > 24.01 || b-t > 24.01) big.push([r-l,b-t]); if (e.title) big.push('title'); });
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), words = []; while (w.nextNode()) { const n = w.currentNode, p = n.parentElement; if (/brain\\s*box|powered by/i.test(n.textContent) && !p.closest('script,style') && vis(p)) words.push(n.textContent.trim().slice(0, 60)); }
  const per = [...document.querySelectorAll('[data-bb-widget]')].map(e => e.dataset.bbWidget + ':' + e.querySelectorAll('.bb-seal').length);
  const raw = [...document.querySelectorAll('.bb *')].filter(e => !e.children.length && /^(w|q|sort|carousel)_\\w+$/.test(e.textContent.trim())).map(e => e.textContent);
  return { over: document.documentElement.scrollWidth - innerWidth, seals: per.join(' '), big, words, raw, gl: document.querySelectorAll('canvas').length, err: [...document.querySelectorAll('.bb-error')].length };
}"""
async def main():
    bad = n = 0
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        for W in (1280, 390, 320):
            c = await b.new_context(viewport={'width': W, 'height': 800}, is_mobile=W < 500, has_touch=W < 500, reduced_motion='reduce')
            for page in ('product', 'home', 'reviews'):
                for look in ('glass', 'paper', 'poster', 'clean'):
                    for extra in ('theme=light&brainbox-core.floating_tab=true', 'theme=dark', 'theme=warm&plan=pro', 'theme=light&empty=1'):
                        pg = await c.new_page(); logs = []; pg.on('pageerror', lambda e: logs.append(str(e)[:200])); pg.on('console', lambda m: logs.append(m.text[:200]) if m.type == 'error' else None)
                        await pg.goto(f'{BASE}&page={page}&look={look}&{extra}', wait_until='load'); await pg.wait_for_timeout(500)
                        await pg.evaluate("async()=>{for(let y=0;y<document.body.scrollHeight;y+=600){scrollTo(0,y);await new Promise(r=>setTimeout(r,60))}}"); await pg.wait_for_timeout(700)
                        r = await pg.evaluate(JS); n += 1; pro = 'plan=pro' in extra
                        issues = []
                        if r['over'] > 0: issues.append(f"overflow {r['over']}")
                        if r['big'] or r['words'] or r['raw'] or r['err'] or logs or r['gl'] > 2: issues.append(str({k: r[k] for k in ('big', 'words', 'raw', 'err', 'gl')}) + str(logs[:2]))
                        cnt = [x.split(':') for x in r['seals'].split()]
                        if pro and any(k != '0' for _, k in cnt): issues.append('seal on Pro: ' + r['seals'])
                        if not pro and 'empty' not in extra and any(k != '1' for w, k in cnt if w != 'floating'): issues.append('seal count: ' + r['seals'])
                        if issues: bad += 1; print(W, page, look, extra, '|', ' | '.join(issues), flush=True)
                        await pg.close()
            await c.close()
        await b.close()
    print(f'{n} pages checked, {bad} with problems')
asyncio.run(main())
