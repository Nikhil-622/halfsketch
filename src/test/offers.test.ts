import { describe, expect, it } from "vitest";
import { promoNote, quote, SHIPPING_RUPEES, type Offer } from "@/lib/offers";

const offer = (over: Partial<Offer>): Offer => ({
  code: "SAVE10", label: "Save", description: "", active: true, percent: 10, flatOff: 0, minOrder: 0, customersOnly: false, ...over,
});
// Same formula createOrder uses for the amount on the UPI code.
const total = (subtotal: number, code: string, offers: Offer[], returning = true) => {
  const q = quote(subtotal, code, offers, returning);
  return Math.max(0, subtotal - (q.ok ? q.discount : 0) + (q.ok ? q.shipping : SHIPPING_RUPEES));
};

describe("promo codes", () => {
  it("takes percent and flat amounts off the pieces", () => {
    expect(total(299, "save10", [offer({})])).toBe(299 - 30 + 90);
    expect(total(299, "FLAT50", [offer({ code: "FLAT50", flatOff: 50, percent: 0 })])).toBe(299 - 50 + 90);
  });

  it("removes shipping for a 0% code", () => {
    expect(total(299, "FREESHIP", [offer({ code: "FREESHIP", percent: 0 })])).toBe(299);
  });

  it("charges full price, and says why, when a code doesn't apply", () => {
    const min = offer({ minOrder: 500 });
    expect(total(299, "SAVE10", [min])).toBe(299 + 90);
    expect(promoNote("save10", quote(299, "SAVE10", [min]))).toMatch(/₹500/);
    expect(promoNote("SAVE10", quote(299, "SAVE10", [offer({ customersOnly: true })], false))).toMatch(/returning customers/);
    expect(promoNote("SAVE10", quote(299, "SAVE10", [offer({ active: false })]))).toMatch(/paused/);
    expect(promoNote("SAVE10", quote(299, "SAVE10", [offer({})]))).toBe("");
    expect(promoNote("", quote(299, "", []))).toBe("");
  });

  it("applies again once a paused code is reactivated", () => {
    expect(quote(299, "SAVE10", [offer({ active: false })]).ok).toBe(false);
    expect(quote(299, "SAVE10", [offer({ active: true })]).ok).toBe(true);
  });
});
