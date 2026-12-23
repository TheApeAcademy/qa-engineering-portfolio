interface Order { id: string; amountKobo: number; status: "pending" | "paid" }
interface WebhookEvent { orderId: string; status: "successful" | "failed"; amountKobo: number; currency: string; txRef: string }
interface Deps {
  verifySignature(rawBody: string, signature: string): boolean;
  getOrder(id: string): Promise<Order | undefined>;
  markPaid(id: string, txRef: string): Promise<void>;
  extendSubscription(orderId: string, days: number): Promise<void>;
}

export async function handleWebhook(rawBody: string, signature: string, deps: Deps): Promise<number> {
  if (!deps.verifySignature(rawBody, signature)) return 401;
  const event: WebhookEvent = JSON.parse(rawBody);
  if (event.status !== "successful") return 200;
  const order = await deps.getOrder(event.orderId);
  if (!order) return 404;
  await deps.markPaid(order.id, event.txRef);
  await deps.extendSubscription(order.id, 30);
  return 200;
}
