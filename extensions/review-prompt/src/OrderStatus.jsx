import '@shopify/ui-extensions/preact';
import {render} from 'preact';
import {useEffect, useState} from 'preact/hooks';

// Order status page: once the order is fulfilled, show a "Review" link for each product.
// The backend only answers for the customer who placed the order.
const ENDPOINT = 'https://app.reviews.brainboxecomlab.com/api/order-prompt';

export default async () => {
  render(<OrderStatus />, document.body);
};

function OrderStatus() {
  const order = shopify.order.value;
  const orderId = order ? order.id : null;
  const cancelled = Boolean(order && order.cancelledAt);
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!orderId || cancelled) return;
    let alive = true;
    (async () => {
      try {
        const token = await shopify.sessionToken.get();
        const res = await fetch(ENDPOINT, {
          method: 'POST',
          headers: {Authorization: `Bearer ${token}`, 'Content-Type': 'application/json'},
          body: JSON.stringify({orderId}),
        });
        if (!res.ok) return;
        const json = await res.json();
        if (alive) setData(json);
      } catch (error) {
        // The prompt is optional: stay hidden if the app can't be reached.
      }
    })();
    return () => {
      alive = false;
    };
  }, [orderId, cancelled]);

  if (!data || data.state === 'off') return null;
  const t = (key, vars) => shopify.i18n.translate(key, vars);
  const rewardKey = data.rewardTrigger === 'video' ? 'reward_video' : data.rewardTrigger === 'media' ? 'reward' : 'reward_any';
  const reward = data.reward ? <s-text color="subdued">{t(rewardKey, {amount: data.reward})}</s-text> : null;

  if (data.state === 'done') {
    return (
      <s-section heading={t('done_heading')}>
        <s-text color="subdued">{t('done_message')}</s-text>
      </s-section>
    );
  }

  if (data.state === 'waiting') {
    return (
      <s-section heading={t('waiting_heading')}>
        <s-stack direction="block" gap="small-200">
          <s-text color="subdued">{t('waiting_message')}</s-text>
          {reward}
        </s-stack>
      </s-section>
    );
  }

  return (
    <s-section heading={t('ready_heading')}>
      <s-stack direction="block" gap="base">
        <s-text color="subdued">{t('ready_message')}</s-text>
        {reward}
        {data.products.map((p) => (
          <s-stack key={p.id} direction="inline" gap="base" alignItems="center">
            {p.image ? <s-image src={p.image} alt="" inlineSize="auto" aspectRatio="1" borderRadius="base" /> : null}
            <s-text type="strong">{p.title}</s-text>
            <s-button href={p.url} target="_blank" variant="secondary">
              {t('review_button')}
            </s-button>
          </s-stack>
        ))}
      </s-stack>
    </s-section>
  );
}
