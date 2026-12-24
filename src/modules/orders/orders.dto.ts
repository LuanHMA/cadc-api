import z from "zod";
import { ProductIdSchema, type ProductStockItemDto } from "../products/products.dto.js";

const dateFromInput = (message: string) =>
    z.iso.date(message).transform((value) => new Date(`${value}T00:00:00.000Z`));

const houseNumberSchema = z
    .string("Número da casa é obrigatório")
    .regex(/^\d+$/, "Número da casa inválido")
    .transform(Number)
    .pipe(z.number().int().min(1).max(999))
    .describe("Número da casa informado como texto numérico, entre 1 e 999.");

// ORDER ID DTO
export const OrderIdSchema = z.string("ID do pedido inválido").uuid("ID do pedido inválido");

export type OrderIdDto = z.infer<typeof OrderIdSchema>;

// FIND ALL ORDERS DTO
export const OrderTypeSchema = z.enum([
    "PENDING_DELIVERY",
    "DELIVERED",
    "PENDING_PICKUP",
    "COMPLETED",
    "CANCELLED"
]).describe(
    "Status do pedido: PENDING_DELIVERY (aguardando entrega), DELIVERED (entregue), PENDING_PICKUP (aguardando retirada), COMPLETED (concluído), CANCELLED (cancelado)",
);

export const SortOrderSchema = z.enum(["asc", "desc"]).describe(
    "Ordenação pela data de criação: asc (crescente) ou desc (decrescente)",
);

export const FindAllOrdersQuerySchema = z.object({
    page: z.coerce.number("Página inválida").int("Página inválida").min(1, "Página inválida").optional(),
    limit: z.coerce.number("Limite inválido").int("Limite inválido").min(1, "Limite inválido").max(100, "Limite inválido").optional(),
    sort: SortOrderSchema.optional(),
    search: z.string("Busca inválida").optional(),
    delivery_date: dateFromInput("Data de entrega inválida").optional(),
    pickup_date: dateFromInput("Data de retirada inválida").optional(),
    status: OrderTypeSchema.optional(),
}).strict();

export type FindAllOrdersDto = z.infer<typeof FindAllOrdersQuerySchema>;

export const PendingPickupsUntilTodayQuerySchema = z.object({
    page: z.coerce.number("Página inválida").int("Página inválida").min(1, "Página inválida").optional(),
    limit: z.coerce.number("Limite inválido").int("Limite inválido").min(1, "Limite inválido").max(100, "Limite inválido").optional(),
}).strict();

export type PendingPickupsUntilTodayQueryDto = z.infer<typeof PendingPickupsUntilTodayQuerySchema>;

// CREATE ORDER DTO
export const OrderPaymentMethodSchema = z.enum([
    "CASH",
    "CREDIT_CARD",
    "DEBIT_CARD",
    "PIX",
    "OTHER",
    "NO_PAID"
]).describe(
    "Forma de pagamento: CASH (dinheiro), CREDIT_CARD (cartão de crédito), DEBIT_CARD (cartão de débito), PIX, OTHER (outro)",
);

const OrderItemBodySchema = z.object({
    product_id: ProductIdSchema,
    qtd: z.number("Quantidade inválida").int("Quantidade inválida").min(1, "Quantidade inválida"),
});

export const CreateOrderBodySchema = z.object({
    customer_id: z.string("ID do cliente inválido").uuid('ID do cliente inválido'),
    delivery_date: dateFromInput("Data de entrega inválida"),
    pickup_date: dateFromInput("Data de retirada inválida"),
    payment_method: OrderPaymentMethodSchema,
    address: z.object({
        street: z.string("Endereço é obrigatório").min(1).max(255),
        district: z.string("Bairro é obrigatório").min(1).max(255),
        house_number: houseNumberSchema.optional(),
        complement: z.string("Complemento é opcional").nullable(),
    }),
    observations: z.string("Observações inválidas").optional(),
    items: z.array(OrderItemBodySchema).min(1, "O pedido deve ter ao menos um item"),
}).strict().refine(
    ({ delivery_date, pickup_date }) => pickup_date >= delivery_date,
    {
        message: "A data de retirada deve ser igual ou posterior à data de entrega",
        path: ["pickup_date"],
    },
);

export type CreateOrderDto = z.infer<typeof CreateOrderBodySchema>;

// CREATE PENDING ORDER DTO
export type CreatePendingOrderDto = {
    order: CreateOrderDto,
    totalPrice: number,
    productItems: ProductStockItemDto[]
}


// UPDATE ORDER DTO
export const UpdateOrderBodySchema = z.object({
    customer_id: z.string("ID do cliente inválido").uuid('ID do cliente inválido').optional(),
    delivery_date: dateFromInput("Data de entrega inválida").optional(),
    pickup_date: dateFromInput("Data de retirada inválida").optional(),
    payment_method: OrderPaymentMethodSchema.optional(),
    observations: z.string("Observações inválidas").optional(),
    status: OrderTypeSchema.optional(),
    items: z.array(OrderItemBodySchema).min(1, "O pedido deve ter ao menos um item").optional(),
}).strict();

export type UpdateOrderDto = z.infer<typeof UpdateOrderBodySchema>;