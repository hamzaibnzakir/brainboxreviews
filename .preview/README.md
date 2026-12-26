# Admin preview

Runs the real admin screens in a browser with sample data and a fake backend. Server imports are
swapped for inert stand-ins (`vite.config.mjs`), so no Shopify session or database is needed.

    npx vite build -c .preview/vite.config.mjs && node .preview/serve.mjs   # http://127.0.0.1:4801
    python3 .preview/shot.py 1280 860 0 home=/app reviews=/app/reviews       # screenshots
    python3 .preview/act.py                                                 # clicks through everything
    PORT=4801 python3 .preview/act2.py pages hero                          # Home's star and the inside pages
    PORT=4801 python3 .preview/fb2.py                                      # flat star, phone, 320 px
    python3 .preview/fb.py                                                  # no WebGL, reduced motion, phone

Never merge the built files to `main`: the landing site deploys from it.

## The store and the checks

- `store.html`: a made-up store running the real theme blocks. Options are listed at the top of `store.ts`. Needs `liquidjs` (`npm i --no-save liquidjs`).
- `check.py`: every store page, look, theme and width. Fails on overflow, errors, or a brand mark over 24x24 px.
- `shop.py`: clicks through the widgets like a shopper. `act.py` does the same for the admin.
- `server-check.mjs`: every route's real loaders and actions against a throwaway local Postgres.
- `shoot.py`: screenshots.
