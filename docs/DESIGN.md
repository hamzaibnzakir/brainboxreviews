# Design and rules for the widgets and the admin

## The idea that ties it together
A review is a physical thing somebody handed you. In the admin, published reviews are paper cards that
build a 3D gold star, behind panels of liquid glass (`app/lib/stage`, no libraries). On the storefront the
same idea comes in four looks the merchant picks from. Widgets carry `data-look` on their root:

| look | what it is |
| --- | --- |
| `glass` | Liquid glass. Thick, clear, bending light at its edges, over slow light made from the store's own accent and star colours. Not a white card with blur. |
| `paper` | Real objects. Card stock with weight, tilt, tape, folds, photo prints, ink. Not a beige card. |
| `poster` | Print design. Huge type, hard rules, colour blocks from the accent colour, confident crops. |
| `clean` | Today's design, polished. For merchants who want quiet. It must keep working. |

Same reviews, four different *layouts and materials*, not four colour themes. The default is `glass`.
Shared tokens are at the end of `brainbox.css` ("looks"). `--bb-star`, `--bb-accent`, `--bb-on-accent` and
`--bb-radius` are set by the merchant, so everything must still work with a red accent, a white accent on
a dark theme, or radius 0. Fonts and text colour come from the store's theme. Never load a font.

## Rules that can get the app pulled. No exceptions.
1. **No new access scopes, no changes to `shopify.app.toml`, no pricing, plan or email-limit changes, no database migrations.**
2. **Storefront branding (App Store rule 5.1.4): our name or logo may appear on a storefront only as one mark of 24x24 px or less, image or text.** That is `.bb-seal`. No visible "BrainBox" or "Powered by" text anywhere on a storefront, no tooltip with the name, never bigger on hover.
3. **Nothing that lets a merchant write, edit, backdate or invent a review.** No sample or fake reviews shown as real, in the admin or on a store. No fake counts, no fake urgency.
4. No rewards or discounts for reviews. No AliExpress, Amazon or Temu imports. (Both exist behind flags that are off. Leave them off, and don't show them.)
5. Imported reviews are never "Verified". Where a review came from shows only in the admin.
6. The storefront loads nothing from other servers: no CDNs, fonts, libraries or analytics. Files live in `extensions/brainbox-reviews/assets`.
7. All review text goes in with `textContent` (the `h()` helper). Never put user text through `innerHTML`.
8. Don't ask merchants or shoppers to rate our app. Don't advertise other apps.

## Quality rules
- **Speed.** `brainbox.js` is on every product page and is 11.9 KB gzipped, `brainbox.css` 5.6 KB. Keep additions small. Anything heavy (3D, big motion) goes in its own asset file, loaded only when the widget is near the screen, after the page is idle. Pass its address with a data attribute: `data-bb-x="{{ 'x.js' | asset_url }}"`. No layout shift when it arrives. All Liquid together must stay under 100 KB.
- **3D without the GPU must still look finished.** Pause off screen. Release WebGL contexts. At most one WebGL canvas per widget, at most two on a page.
- **`prefers-reduced-motion`:** everything readable, nothing moves by itself.
- Works from 320 px to 1920 px, no sideways scroll, tap targets 44 px on touch, keyboard and screen reader usable, focus visible, text contrast 4.5:1 on light, dark and warm themes.
- Old Safari (16) and mid-range Android: put `color-mix`, `backdrop-filter` and friends behind a sensible fallback.
- Admin pages follow "Built for Shopify": light page background, white cards, black or neutral main buttons, a back button on subpages, clear labels, no pressure copy. The dark violet 3D stage stays inside its card.
- Copy: short, plain, specific, sentence case. No em dashes, no exclamation marks, no emoji in UI, no "effortless" or "powerful".
- No new packages. No model names or AI tool names in code, comments or commits.
- Code style: `brainbox.js` is ES5-style with no build step (`var`, `function`, `h()`). Comments only where the reason isn't obvious.

Preview and checks: see `.preview/README.md`.
