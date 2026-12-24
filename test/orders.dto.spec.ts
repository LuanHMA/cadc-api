import { describe, expect, it } from "vitest";
import { CreateOrderBodySchema, OrderPaymentMethodSchema, OrderTypeSchema } from "../src/modules/orders/orders.dto.js";

describe("Order status and payment method validation", () => {
    it("accepts NO_PAID as a payment method, not as an order status", () => {
        expect(OrderPaymentMethodSchema.safeParse("NO_PAID").success).toBe(true);
        expect(OrderTypeSchema.safeParse("NO_PAID").success).toBe(false);
    });

    it("requires pickup to be on or after delivery", () => {
        const result = CreateOrderBodySchema.safeParse({
            customer_id: "8a4af66b-20b7-4e41-b5a3-4ea35c141849",
            delivery_date: "2026-12-26",
            pickup_date: "2026-12-25",
            payment_method: "PIX",
            address: { street: "Rua A", district: "Centro", complement: null },
            items: [{ product_id: "CHAIR", qtd: 1 }],
        });

        expect(result.success).toBe(false);
    });
});
