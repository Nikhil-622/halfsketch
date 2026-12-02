import { createServerFn } from "@tanstack/react-start";
import { listOffersServer, listOffersServerStrict, promoNote, quote, SHIPPING_RUPEES } from "./offers";
import { hasOrdered, serverProduct } from "./studio";

export interface Customer {
  customerName: string; email: string; phone: string;
  address: string; city: string; state: string; postalCode: string;
}
export interface OrderItem { slug: string; name: string; price: number; quantity: number; edition?: string }
export { SHIPPING_RUPEES };
export const PROMO_KEY = "halfsketch-promo";
export const PENDING_CHECKOUT_KEY = "halfsketch-pending-checkout";

export const UPI_ID = "dishasondur05@oksbi";

export function upiPayLink(amount: number) {
  const query = [
    `pa=${encodeURIComponent(UPI_ID)}`,
    `pn=${encodeURIComponent("Disha Sondur")}`,
    `am=${encodeURIComponent(amount.toFixed(2))}`,
    "cu=INR",
  ].join("&");
  return `upi://pay?${query}`;
}

export interface Order {
  orderId: string; customer: Customer; items: OrderItem[];
  subtotal: number; shipping: number; discount?: number; total: number; status: string; createdAt: string;
  paymentStatus?: string; fulfillment?: string;
  /** The promo code the shopper entered (upper-cased), and why it didn't apply if it didn't. Not stored in Firestore. */
  promo?: string; promoNote?: string;
}
export type SavedOrder = Order;
export type PricedOrder = Omit<Order, "orderId" | "createdAt">;

export function orderStatusLabel(status: string) {
  if (status === "order_cancelled") return "Order cancelled";
  return status === "order_confirmed" ? "Order confirmed" : "Order placed";
}

export const isMailClub = (order: Pick<Order, "items">) => order.items.some((item) => item.edition);

interface Input { customer: Customer; items: { slug: string; quantity: number }[]; promo?: string }

const str = (v: unknown, max = 300) => {
  if (typeof v !== "string" || !v.trim() || v.length > max) throw new Error("Please fill in every field.");
  return v.trim();
};

// Order submission only — payment (e.g. Razorpay) will be a separate step later.
// Prices are decided here. The browser then stores the priced order in Firestore.
export const createOrder = createServerFn({ method: "POST" })
  .inputValidator((d: Input): Input => {
    const c = d?.customer ?? ({} as Customer);
    const customer: Customer = {
      customerName: str(c.customerName, 120), email: str(c.email, 200), phone: str(c.phone, 30),
      address: str(c.address, 500), city: str(c.city, 100), state: str(c.state, 100), postalCode: str(c.postalCode, 12),
    };
    if (!/^\S+@\S+\.\S+$/.test(customer.email)) throw new Error("Please enter a valid email.");
    if (!Array.isArray(d.items) || d.items.length === 0 || d.items.length > 50) throw new Error("Your cart is empty.");
    const promo = typeof d.promo === "string" ? d.promo.slice(0, 40) : "";
    return { customer, items: d.items.map((i) => ({ slug: String(i.slug), quantity: Math.floor(Number(i.quantity)) })), promo };
  })
  .handler(async ({ data }): Promise<PricedOrder> => {
    const items: OrderItem[] = [];
    // Look up every piece and the offers at the same time instead of one after another.
    const code = (data.promo ?? "").trim().toUpperCase();
    // With a code, never fall back to "no offers" silently — that would charge full price without saying so.
    const offersRead = code
      ? listOffersServerStrict().catch(() => { throw new Error("We couldn't check your promo code just now. Please try again."); })
      : listOffersServer();
    const [products, offers] = await Promise.all([Promise.all(data.items.map((i) => serverProduct(i.slug))), offersRead]);
    for (const [n, i] of data.items.entries()) {
      const p = products[n];
      if (!p || p.status === "retired") throw new Error("One of the pieces in your cart is no longer available.");
      if (p.price <= 0 || p.status === "coming-soon") throw new Error(`"${p.name}" isn't available to order yet.`);
      if (!p.available || p.stock < 1) throw new Error(`"${p.name}" is sold out.`);
      // Any quantity up to what the studio has left (set in Admin → Stock).
      if (!Number.isInteger(i.quantity) || i.quantity < 1 || i.quantity > p.stock) throw new Error(`Only ${p.stock} of "${p.name}" left.`);
      items.push({ slug: p.slug, name: p.name, price: p.price, quantity: i.quantity, ...(p.edition ? { edition: p.edition } : {}) });
    }
    const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
    const email = data.customer.email.toLowerCase();
    const matched = offers.find((offer) => offer.active && offer.code === code);
    const active = matched?.customersOnly ? await hasOrdered(email) : true;
    const priced = quote(subtotal, data.promo, offers, active);
    const shipping = priced.ok ? priced.shipping : SHIPPING_RUPEES;
    const discount = priced.ok ? priced.discount : 0;
    return {
      customer: { ...data.customer, email },
      items,
      subtotal,
      shipping,
      discount,
      total: Math.max(0, subtotal - discount + shipping),
      status: "order_placed",
      ...(code ? { promo: code } : {}),
      ...(promoNote(code, priced) ? { promoNote: promoNote(code, priced) } : {}),
    };
  });
