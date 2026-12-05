# Filling in the App Store listing with Claude in Chrome

Claude Code in the cloud can't drive your browser. Your normal Claude chat (claude.ai or the desktop app) can, through the Claude in Chrome extension. Do this:

1. In Chrome, sign in to the Partner Dashboard (https://partners.shopify.com) yourself.
2. Download the images below to your computer (you upload them; Claude in Chrome can't pick files from your disk):
   - App icon: https://reviews.brainboxecomlab.com/listing/app-icon-1200.png
   - Screenshots, upload in this order:
     https://reviews.brainboxecomlab.com/listing/1-dashboard.png
     https://reviews.brainboxecomlab.com/listing/2-storefront.png
     https://reviews.brainboxecomlab.com/listing/3-import.png
     https://reviews.brainboxecomlab.com/listing/4-requests.png
     https://reviews.brainboxecomlab.com/listing/5-reviews.png
     https://reviews.brainboxecomlab.com/listing/6-settings.png
3. Open a new Claude chat with Claude in Chrome on, and paste everything in the box below.

---

```text
Use Claude in Chrome to fill in my Shopify App Store listing for my app "BrainBox Reviews" in the Shopify Partner Dashboard. I am already signed in.

Rules:
- Do NOT press Submit / Submit for review / Publish. Save drafts only. Stop and tell me when everything is filled.
- Do not change pricing amounts, the app name, or any API credentials.
- Do not upload files; when a field needs a file (icon, screenshots, video), tell me and wait while I upload it.
- If a field's character limit is shorter than my text, shorten it without adding claims, and tell me what you changed.
- Never add features that aren't in the text below (no AI, no checkout or order status page prompt, no competitor names).
- Read each page before typing; Shopify renames fields, so match my text to the closest field and list anything you couldn't place.

Steps:
1. Go to https://partners.shopify.com → Apps → BrainBox Reviews.
2. API access (or "API access requests"): find "Protected customer data access". Request access to customer data with Name and Email fields. Reasons: send review request emails after an order is fulfilled; show the reviewer's first name and last initial on their review. Data protection answers: data is used only for review emails and reviews; sent only over HTTPS; deleted on customers/redact and shop/redact webhooks; customers can unsubscribe from every email; we keep only a one-way hash of unsubscribed emails. Save the request (stop before final submit if it asks, and show me).
3. Distribution → Shopify App Store → Manage listing (or "Create listing") → English.
4. Fill every field from LISTING TEXT below: app name, subtitle/tagline, introduction, details, feature list, search terms, category (Store design → Social proof → Product reviews, or the closest "Reviews" category), support email, privacy policy URL, support/FAQ URL, marketing website.
5. Pricing section: add a Free plan and a Pro plan exactly as in LISTING TEXT (Pro: $9/month or $84/year, 30-day free trial). If it asks whether billing goes through Shopify, answer yes (Shopify Billing API).
6. Images: ask me to upload the app icon and the six screenshots in order (1-dashboard → 6-settings). Alt text for each: "BrainBox Reviews dashboard", "Product reviews widget with photo gallery", "Import reviews from a CSV or product link", "Automatic review request emails", "Review moderation", "Review email settings".
7. Demo/screencast: tell me it's required and wait (I'll record it).
8. App review / submission page: paste TESTING INSTRUCTIONS into "Testing instructions" (or "Instructions for reviewers"). Contact email for review: hamza@brainboxecomlab.com.
9. Report back: what's saved, what still needs me (uploads, screencast, protected data), and any field you couldn't fill.

LISTING TEXT:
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
2. Open a product page on the storefront and submit a review with a photo. It appears in BrainBox Reviews → Reviews, where you can publish it, reply and feature it.
3. Fulfill a test order with your own email address. A review request appears under Review requests; click "Send now". The email has review links and an unsubscribe link.
4. Import & export: upload a CSV (a sample is available from the "Sample CSV" button), or paste an AliExpress product link, pick a product and tick the same-product confirmation.
5. Plans: upgrade monthly or yearly. On a development store this is a free test charge with the 30-day trial. Pro unlocks Integrations (Google Shopping feed, Klaviyo, Flow, webhook), Product groups and Custom review questions in Settings.
6. Uninstalling removes the theme blocks automatically; shop data is deleted on the shop/redact webhook.
```
