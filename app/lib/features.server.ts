// Features that depend on something outside the code being switched on.

/**
 * The thank-you / order status review prompt (extensions/review-prompt) needs network access
 * approved by Shopify before it can be released. Until then the setting stays hidden, so
 * merchants are never told to add a block that doesn't exist.
 * Set CHECKOUT_PROMPT_LIVE=true once the extension is released.
 */
export function checkoutPromptLive() {
  return process.env.CHECKOUT_PROMPT_LIVE === "true";
}
