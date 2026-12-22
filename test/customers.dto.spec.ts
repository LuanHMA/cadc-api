import { describe, expect, it } from "vitest";
import { CreateCustomerBodySchema, UpdateCustomerBodySchema } from "../src/modules/customers/customers.dto.js";

describe("Customer address validation", () => {
    it("allows customer address fields to be omitted or cleared", () => {
        expect(CreateCustomerBodySchema.parse({ name: "Ana" })).toEqual({ name: "Ana" });
        expect(UpdateCustomerBodySchema.parse({
            street: null,
            district: null,
            house_number: null,
            complement: null,
        })).toEqual({
            street: null,
            district: null,
            house_number: null,
            complement: null,
        });
    });

    it("validates address values that are provided", () => {
        expect(CreateCustomerBodySchema.parse({
            name: "Ana",
            street: "Rua A",
            district: "Centro",
            house_number: "25",
        })).toMatchObject({
            street: "Rua A",
            district: "Centro",
            house_number: 25,
        });
        expect(UpdateCustomerBodySchema.safeParse({ street: "" }).success).toBe(false);
        expect(UpdateCustomerBodySchema.safeParse({ district: "B".repeat(256) }).success).toBe(false);
        expect(UpdateCustomerBodySchema.safeParse({ house_number: "12A" }).success).toBe(false);
        expect(UpdateCustomerBodySchema.safeParse({ house_number: "1000" }).success).toBe(false);
    });
});
