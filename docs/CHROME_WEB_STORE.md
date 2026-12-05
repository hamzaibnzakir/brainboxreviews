# Publishing the BrainBox Reviews Importer to the Chrome Web Store

Until the extension is published, the Import page offers the zip (`public/brainbox-extension.zip`) with developer-mode steps. Once it is live, set `CHROME_EXTENSION_URL` and the page switches to a one-click "Add to Chrome" flow.

## 1. Build the package

```bash
node scripts/build-extension.mjs --store
```

Upload `chrome-web-store.zip` (files at the zip root, which the store requires; the `public/` zip has a folder inside for "Load unpacked" and will be rejected). Bump `version` in `chrome-extension/manifest.json` for every new upload.

## 2. Developer account

1. Go to https://chrome.google.com/webstore/devconsole and sign in with the Google account that will own the listing.
2. Pay the one-time registration fee and verify the contact email (use the public support address, hamza@brainboxecomlab.com).
3. Turn on 2-step verification on that Google account (required to publish).

## 3. Store listing

- **Name:** BrainBox Reviews Importer
- **Summary (132 chars max):** Import reviews of the products you sell from AliExpress, Amazon and Temu into your Shopify store with BrainBox Reviews.
- **Category:** Tools (or Shopping)
- **Language:** English
- **Description:**

  > Bring the reviews of the products you sell into your Shopify store.
  >
  > BrainBox Reviews Importer works with the BrainBox Reviews Shopify app. Open your supplier's product page on AliExpress, Amazon or Temu, pick the matching product in your store, choose filters (minimum rating, with photos only, country) and import. Photos are copied into your Shopify Files.
  >
  > - Only import reviews of the same product you sell. The extension asks you to confirm this every time.
  > - Imported reviews never get a Verified buyer badge.
  > - You can edit, hide or delete any imported review from the BrainBox Reviews admin.
  >
  > Requires the BrainBox Reviews app on your Shopify store. Connect the extension with the key shown on the app's Import page.

- **Screenshots (1280×800):** the popup on an AliExpress product page; the Import page in the Shopify admin; imported reviews in the reviews widget.
- **Small promo tile (440×280):** logo on the iris background (`brand/`).
- **Icon:** `chrome-extension/icons/icon128.png`.

## 4. Privacy tab

- **Single purpose:** Import product reviews from a marketplace product page into the merchant's Shopify store through the BrainBox Reviews app.
- **Permission justifications:**
  - `activeTab`, `scripting`: read the reviews on the product page the merchant has open when they click Import.
  - `storage`: remember the connection key and the merchant's import settings.
  - Host permissions for AliExpress: load review pages for the product the merchant chose.
  - Host permission for app.reviews.brainboxecomlab.com: send the selected reviews to the merchant's BrainBox Reviews account.
  - Optional `https://*/*`: asked for only when the merchant imports from another store's product page.
- **Remote code:** No.
- **Data usage:** tick "Website content" (review text and photos from the page the merchant opens). Certify that data is not sold, not used for unrelated purposes and not used for credit decisions.
- **Privacy policy URL:** https://reviews.brainboxecomlab.com/privacy

## 5. Submit and switch the app over

1. Visibility: Public (or Unlisted if you only want merchants with the link). Submit for review; it usually takes a few days.
2. When it is approved, copy the listing URL (`https://chromewebstore.google.com/detail/...`).
3. On the VPS, add it to `/opt/brainboxreviews/deploy/.env`:

   ```
   CHROME_EXTENSION_URL=https://chromewebstore.google.com/detail/...
   ```

4. Restart the app container. The Import page now links to the Chrome Web Store instead of the zip.
