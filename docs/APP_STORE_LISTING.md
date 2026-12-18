# App Store listing draft (BrainBox Reviews)

Paste these into Partner Dashboard → Apps → BrainBox Reviews → Distribution → App listing. Check each field's character limit in the form; the dashboard enforces them.

Rules this copy follows (Shopify reviews the listing against the app):
- Only features that work today. AI summaries and the checkout review prompt are left out until they are live.
- No other apps or competitors by name.
- Every claim matches what the app does (for example: imported reviews never get a Verified buyer badge).

**App name:** BrainBox Reviews

**Tagline / subtitle:** Photo reviews, review imports and Q&A, with a generous free plan

**App introduction:**
Collect photo and video reviews automatically, import the reviews you already have, and show star ratings across your store and in Google search.

**App details:**
BrainBox Reviews collects reviews for you. Customers get an email after their order is fulfilled, rate with one click and can add photos or videos. Thank them with a one-time discount code.

Already have reviews? Upload the CSV export from your current review app and they come across with ratings, photos, dates and replies, free and unlimited. You can also bring in reviews of the same product from your supplier's AliExpress, Amazon or Temu listing. Imported reviews never get a Verified buyer badge.

Show stars on product and collection pages, a full reviews widget with a photo gallery, a reviews carousel, an all-reviews page, a floating reviews tab and a trust badge. Add Google rich snippets and let shoppers ask questions you answer from the admin.

**Feature list:**
- Unlimited reviews, and 30 review request emails a day on the free plan
- Switch from your current review app with a CSV in minutes, free
- Photo and video reviews stored in your Shopify Files
- Automatic review request emails with reminders and one-click unsubscribe
- Discount code rewards for photo and video reviews
- Product questions and answers
- Star ratings, carousel, all-reviews page, floating tab and trust badge
- Google rich snippets, 7 languages, moderation and alerts
- Pro: star ratings in Google Shopping, Klaviyo and Shopify Flow

**Pricing (Partner Dashboard → Pricing):**
- Free: $0. Unlimited reviews, photo and video reviews, every widget, Q&A, rewards, 30 review request emails a day, unlimited CSV imports, marketplace imports of 30 reviews per product, rich snippets. "Powered by BrainBox Reviews" branding.
- Pro: $9/month, or $84/year ($7/month), 30-day free trial. Adds the Google Shopping reviews feed, unlimited review request emails, custom review questions, product groups, Klaviyo, Shopify Flow and webhooks, marketplace imports up to 2,000 reviews per product, no branding, priority support.

Add later, once live: "AI review summaries and AI reply drafts" (Pro, when DEEPINFRA_API_KEY is set) and "Review prompt on the thank-you and order status pages" (Free, when CHECKOUT_PROMPT_LIVE=true).

**URLs:**
- Privacy policy: https://reviews.brainboxecomlab.com/privacy
- Support / FAQ: https://reviews.brainboxecomlab.com/support
- Marketing site: https://reviews.brainboxecomlab.com
- Support email: hamza@brainboxecomlab.com

**Search terms:** product reviews, photo reviews, review import, review request email, google reviews

**Testing instructions for Shopify reviewers:**
1. Install the app. Home shows a setup guide. Click "Turn on the BrainBox app embed" and "Add the reviews widget to product pages"; each opens the theme editor with the block placed. Save the theme.
2. Open a product page on the storefront and submit a review with a photo. It appears in BrainBox Reviews → Reviews, where you can publish it, reply and feature it. Merchants cannot write reviews or change a review's text, rating, name or date: reviews only come from customers (storefront form and review request emails) or from importing a store's own existing reviews. Reviews added by hand in earlier versions are hidden and cannot be published.
3. Fulfill a test order with your own email address. A review request appears under Review requests; click "Send now". The email has review links and an unsubscribe link.
4. Import & export: upload a CSV (a sample is available from the "Sample CSV" button), or paste an AliExpress product link, pick a product and tick the same-product confirmation.
5. Plans: upgrade monthly or yearly. On a development store this is a free test charge with the 30-day trial. Pro unlocks Integrations (Google Shopping feed, Klaviyo, Flow, webhook), Product groups and Custom review questions in Settings.
6. Uninstalling removes the theme blocks automatically; shop data is deleted on the shop/redact webhook.

Still needed:
- App icon: brand/app-icon-1200.png
- Screenshots (1600×900): ready in brand/listing/ (1-dashboard … 6-settings), upload in that order. Regenerate with `node .preview/listing.cjs` (preview harness, local only).
- Screencast of setup and the main features (required for review)
- Protected customer data: request access to customer name and email (Partner Dashboard → API access → Protected customer data)
