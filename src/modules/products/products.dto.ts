import z from "zod";
import { Product } from "./products.entities.js";

// UPDATE PRODUCT DTO
export const UpdateProductBodySchema = z.object({
    stock: z.number("Estoque é obrigatório").min(0).optional(),
    unit_price: z.number("Preço unitário é obrigatório").min(0).optional(),
    promocional_price: z.number("Preço promocional é opcional").min(0).optional(),
});

export type UpdateProductDto = z.infer<typeof UpdateProductBodySchema>;

// FIND UNIQUE PRODUCT PARAMS DTO
export const ProductIdSchema = z.enum(["TABLE", "CHAIR", "KIT"], "Produto inválido").describe(
    "Tipo do produto: TABLE (mesa), CHAIR (cadeira), KIT (kit com 1 mesa e 4 cadeiras)",
)

export type ProductIdDto = z.infer<typeof ProductIdSchema>;

export const StockCalendarQuerySchema = z.object({
    month: z.coerce.number("Mês inválido").int("Mês inválido").min(1, "Mês inválido").max(12, "Mês inválido"),
    year: z.coerce.number("Ano inválido").int("Ano inválido").min(1900, "Ano inválido").max(9999, "Ano inválido"),
}).strict();

export type StockCalendarQueryDto = z.infer<typeof StockCalendarQuerySchema>;

// STOCK BODY DTO
export const StockBodySchema = z.object({
    chairs: z.object({
        id: z.literal("CHAIR").describe("Tipo do produto. Valor fixo: CHAIR (cadeira)"),
        quantity: z.number("Quantidade de cadeiras é obrigatória").int().min(0),
    }),
    tables: z.object({
        id: z.literal("TABLE").describe("Tipo do produto. Valor fixo: TABLE (mesa)"),
        quantity: z.number("Quantidade de mesas é obrigatória").int().min(0),
    }),
})

export type StockBodyDto = z.infer<typeof StockBodySchema>;

export type StockMovementDto = {
    id: Product['id'],
    quantity: number
}

export type ProductStockItemDto = {
    product: Product,
    quantity: number
}

export type UpdateKitStockDto = {
    id: Exclude<Product['id'], "KIT">
    quantity: number
}
