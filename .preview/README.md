# Admin preview

Runs the real admin screens in a browser with sample data and a fake backend. Server imports are
swapped for inert stand-ins (`vite.config.mjs`), so no Shopify session or database is needed.

    npx vite build -c .preview/vite.config.mjs && node .preview/serve.mjs   # http://127.0.0.1:4801
    python3 .preview/shot.py 1280 860 0 home=/app reviews=/app/reviews       # screenshots
    python3 .preview/act.py                                                 # clicks through everything
    python3 .preview/fb.py                                                  # no WebGL, reduced motion, phone

Hosted at a sub-path, build with `PREVIEW_BASE=/that-path/`.

Never merge the built files to `main`: the landing site deploys from it.
