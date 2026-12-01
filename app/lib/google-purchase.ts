export type GooglePurchase = {
  transaction_id: string;
  value: number;
  currency: string;
  shipping: number;
  tax: number;
  items: { item_id: string; item_name: string; price: number; quantity: number }[];
};

// Only call with a Stripe session retrieved on the server and verified as this store's order.
export function googlePurchase(session: {
  livemode: boolean; status: string | null; payment_status: string;
  currency: string | null; amount_total: number | null;
  total_details: { amount_shipping: number | null; amount_tax: number } | null;
}, transactionId: string, items: GooglePurchase['items']): GooglePurchase | null {
  if (!session.livemode || session.status !== 'complete' || session.payment_status !== 'paid' ||
      session.currency !== 'usd' || session.amount_total === null || !items.length) return null;
  const shipping = session.total_details?.amount_shipping ?? 0;
  const tax = session.total_details?.amount_tax ?? 0;
  const value = session.amount_total - shipping - tax;
  if (!Number.isSafeInteger(value) || value < 0 || !items.every(item => Number.isFinite(item.price) && item.price >= 0 && Number.isInteger(item.quantity) && item.quantity > 0)) return null;
  return { transaction_id: transactionId, value: value / 100, currency: 'USD', shipping: shipping / 100, tax: tax / 100, items };
}
