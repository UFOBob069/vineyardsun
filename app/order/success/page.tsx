import type { Metadata } from "next";
import { getOrderByStripeSession } from "../../../db/orders";
import { OrderSuccessClient } from "./OrderSuccessClient";
import { getStripe } from "../../lib/stripe";
import { googlePurchase, type GooglePurchase } from "../../lib/google-purchase";
import { GooglePurchaseEvent } from "../../components/GoogleMeasurement";
import { createHash } from "node:crypto";

export const metadata: Metadata = {
  title: "Order received | Vineyard Sun",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function OrderSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  const { session_id: sessionId } = await searchParams;
  const validSessionId =
    typeof sessionId === "string" && /^cs_(test_|live_)?[A-Za-z0-9]+$/.test(sessionId)
      ? sessionId
      : null;
  const order = validSessionId
    ? await getOrderByStripeSession(validSessionId).catch(() => null)
    : null;

  let confirmed = order?.checkoutStatus === "paid";
  let purchase: GooglePurchase | null = null;
  if (order && validSessionId) {
    const session = await getStripe().checkout.sessions.retrieve(validSessionId).catch(() => null);
    const matched = session?.metadata?.order_id === order.id;
    confirmed = confirmed || Boolean(session && matched && ["paid", "no_payment_required"].includes(session.payment_status));
    if (session?.livemode && matched && session.status === "complete" && session.payment_status === "paid") {
      const lines = await getStripe().checkout.sessions.listLineItems(validSessionId, { limit: 100, expand: ["data.price.product"] }).catch(() => null);
      const items: GooglePurchase['items'] = [];
      for (const line of lines?.data ?? []) {
        const product = line.price?.product;
        if (!product || typeof product === "string" || product.deleted) continue;
        const saved = order.cart.find(item => item.productHandle === product.metadata.product_handle && String(item.variantId) === product.metadata.variant_id);
        if (!saved || !line.quantity) continue;
        items.push({ item_id: `${saved.productId}-${saved.variantId}`, item_name: saved.productTitle, quantity: line.quantity, price: (line.amount_total - line.amount_tax) / 100 / line.quantity });
      }
      if (lines && !lines.has_more && items.length === lines.data.length) {
        purchase = googlePurchase(session, createHash("sha256").update(session.id).digest("hex"), items);
      }
    }
  }
  return (
    <><GooglePurchaseEvent purchase={purchase} /><OrderSuccessClient
      orderNumber={order ? order.id.slice(0, 8).toUpperCase() : null}
      testMode={Boolean(validSessionId?.startsWith("cs_test_"))}
      confirmed={confirmed}
      sessionId={validSessionId}
      purchased={confirmed ? order?.cart ?? [] : []}
      canRefresh={Boolean(order)}
    /></>
  );
}
