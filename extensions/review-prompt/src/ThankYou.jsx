import '@shopify/ui-extensions/preact';
import {render} from 'preact';

// Thank you page: the order hasn't arrived yet, so this only sets expectations.
// Review links appear on the Order status page once the order is fulfilled.
export default async () => {
  render(<ThankYou />, document.body);
};

function ThankYou() {
  const settings = shopify.settings.value || {};
  const heading = settings.heading || shopify.i18n.translate('thankyou_heading');
  const message = settings.message || shopify.i18n.translate('thankyou_message');
  return (
    <s-box padding="base" border="base" borderRadius="base">
      <s-stack direction="block" gap="small-200">
        <s-text type="strong">★★★★★ {heading}</s-text>
        <s-text color="subdued">{message}</s-text>
      </s-stack>
    </s-box>
  );
}
