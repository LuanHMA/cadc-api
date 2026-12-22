import { describe, expect, it } from "vitest";
import { OrderPaymentMethodSchema, OrderTypeSchema } from "../src/modules/orders/orders.dto.js";

describe("Order status and payment method validation", () => {
    it("accepts NO_PAID as a payment method, not as an order status", () => {
        expect(OrderPaymentMethodSchema.safeParse("NO_PAID").success).toBe(true);
        expect(OrderTypeSchema.safeParse("NO_PAID").success).toBe(false);
    });
});
