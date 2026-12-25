# BrainBox Reviews

A Shopify app for product reviews: photo and video reviews, review request emails, discount rewards, Q&A, star ratings, a carousel, an all-reviews page, a floating reviews tab, Google rich snippets, 7 storefront languages, CSV import/export, and review import from AliExpress, Amazon, Temu and other stores (with a Chrome extension).

**Plans**
- The thank-you / order status review prompt (`extensions/review-prompt`) stays hidden until `CHECKOUT_PROMPT_LIVE=true` (needs Shopify network access approval first).
- **Free:** unlimited reviews, every widget, Q&A, rewards, 30 review-request emails a day, unlimited CSV imports, 30 marketplace reviews per product. A BrainBox mark on widgets (24x24 px at most, App Store rule 5.1.4) and "Powered by BrainBox Reviews" in emails. See `app/lib/plans.ts`.
- **Pro:** $9 every 30 days, or $84 a year, with a 14-day free trial. Adds the Google Shopping reviews feed, AI summaries and reply drafts (hidden until `DEEPINFRA_API_KEY` is set), custom review questions, product groups, Klaviyo / Shopify Flow / webhooks, unlimited emails, 2,000 marketplace reviews per import, no watermark.

Built on the Shopify React Router app template, with Prisma + PostgreSQL, Polaris web components and a theme app extension.

## Layout

| Path | What |
| --- | --- |
| `app/routes/app.*` | Admin pages (dashboard, reviews, Q&A, requests, import/export, settings, plans) |
| `app/routes/proxy.*` | Storefront API behind the app proxy `/apps/brainbox/*` (reviews, submit, questions, helpful, email write page) |
| `app/routes/webhooks.*` | Uninstall, billing, `orders/fulfilled`, GDPR webhooks |
| `app/routes/api.extension.*` | API used by the Chrome extension (key auth, CORS) |
| `app/routes/jobs.run.tsx` | `POST /jobs/run` with `Authorization: Bearer $CRON_SECRET` runs the background jobs once |
| `app/models/` | Reviews, requests (emails), notifications (rewards, alerts), questions, imports, shop settings |
| `app/lib/` | Email (Brevo), billing, plans, CSV, moderation, tokens, scheduler, importers |
| `extensions/brainbox-reviews/` | Theme app extension: blocks, app embed, `brainbox.js`/`.css`, locales |
| `chrome-extension/` | MV3 importer extension, zipped into `public/brainbox-extension.zip` at build |
| `landing/` | Static marketing site + privacy, terms and support pages (Vercel) |
| `deploy/` | Docker Compose (Postgres + app + Caddy), Caddyfile, backup script, `.env.example` |
| `tests/` | Unit tests and a database test for the email limits |

## Background jobs

An in-process scheduler runs every minute (`app/lib/scheduler.server.ts`):
- queued link imports
- copying imported media into Shopify Files
- review-request emails and reminders

Set `DISABLE_SCHEDULER=true` to turn it off and call `POST /jobs/run` from an external cron instead. Run only one app instance with the scheduler on. Claiming each email row makes double sends unlikely, but one instance is the supported setup.

### Email budget

Brevo's free plan allows 300 emails a day for the whole app (`EMAIL_DAILY_LIMIT`). Pro stores send first. When the day's budget is used up, the remaining emails wait until the next day. Free stores also have a per-store limit of 10 per month; requests over that limit are marked *skipped* with an upgrade note.

## Local development

```bash
npm install
```

```bash
npm run dev
```

`shopify app dev` needs a Partner account, a dev store and a Postgres `DATABASE_URL` in `.env`. Without `BREVO_API_KEY`, emails are logged instead of sent.

## Checks

```bash
npx tsc --noEmit
```

```bash
npm run lint
```

```bash
npm test
```

```bash
DATABASE_URL=postgresql://user:pass@localhost:5432/brainbox_test npx prisma migrate deploy && npm run test:db
```

The database test deletes its own test shops and the `EmailDay` table, so use a throwaway database.

## Deploying to the VPS

1. Point DNS for `app.reviews.brainboxecomlab.com` (A record) at the VPS.
2. Install Docker, clone the repo to `/opt/brainboxreviews`, then `cp deploy/.env.example deploy/.env` and fill it in.
3. Start the stack:
   ```bash
   docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d --build
   ```
   Caddy gets the HTTPS certificate automatically. Migrations run when the app container starts. Health check: `https://app.reviews.brainboxecomlab.com/healthz`.
4. Set up nightly backups in root's crontab:
   ```
   15 3 * * * /opt/brainboxreviews/deploy/backup.sh >> /var/log/brainbox-backup.log 2>&1
   ```
5. To update: `git pull`, then run the same `docker compose ... up -d --build`.

## Shopify configuration

`shopify.app.toml` holds the scopes, webhooks, app proxy (`/apps/brainbox` → `/proxy`) and the compliance webhooks. After the app is created in the Partner Dashboard:

```bash
npm run config:link
```

```bash
npm run deploy
```

`deploy` pushes the config and the theme extension. Set `application_url` and the redirect URLs to `https://app.reviews.brainboxecomlab.com`.

Billing uses the Billing API (`BrainBox Pro`). `SHOPIFY_BILLING_TEST=true` makes test charges; set it to `false` before launch.

## Chrome extension

`npm run build` writes `public/brainbox-extension.zip`, pointed at `SHOPIFY_APP_URL`. Merchants download it from **Import & export**, then load it in Chrome with *Load unpacked* (Developer mode) and paste a connection key created on the same page.

## Known limits / not yet tested live

- **AliExpress link import:** the server fetch uses AliExpress's public feedback endpoint. That couldn't be reached from the build environment, so it is untested live. If AliExpress blocks the VPS, the admin tells merchants to use the Chrome extension, which reads reviews in their own browser.
- **Amazon:** the server fetch only sees the reviews on the product page. The extension follows the review pages (sign in to Amazon to get more than the first page).
- **Temu:** extension only.
- Marketplaces change their pages often, so the readers in `chrome-extension/extractors.js` and `app/lib/importers/marketplaces.server.ts` will need occasional updates.

## Shopify security settings (Dev Dashboard)

- **IP allowlist is enforced.** Admin API calls are accepted only from the VPS: `169.58.171.152/32` and `2a02:c207:2350:6076::1/128`. Before moving the backend to another server, add its IPs in Dev Dashboard → BrainBox Reviews → Settings → IP allowlist, or every Admin API call will fail with 403.
- **Network access** is declared in `shopify.app.toml` (`allowed_sources = []`). If storefront code ever loads from or calls an external server, add it there and deploy, or Shopify will reject the deploy.
