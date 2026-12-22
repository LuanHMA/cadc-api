import z from "zod";

const houseNumberSchema = z
    .string("Número da casa é obrigatório")
    .regex(/^\d+$/, "Número da casa inválido")
    .transform(Number)
    .pipe(z.number().int().min(1).max(999))
    .describe("Número da casa informado como texto numérico, entre 1 e 999.");

const optionalAddressTextSchema = (label: string) =>
    z.string(`${label} inválido`).min(1, `${label} não pode ser vazio`).max(255, `${label} deve ter no máximo 255 caracteres`).nullable().optional();

const optionalAddressSchema = {
    street: optionalAddressTextSchema("Endereço"),
    district: optionalAddressTextSchema("Bairro"),
    house_number: houseNumberSchema.nullable().optional(),
    complement: z.string("Complemento inválido").nullable().optional(),
};

export const CustomerIdSchema = z.object({
    id: z.string("ID é obrigatório").uuid("ID deve ser um UUID válido"),
});

export type CustomerIdDto = z.infer<typeof CustomerIdSchema>;


// CREATE CUSTOMER DTO
export const CreateCustomerBodySchema = z.object({
    name: z.string("Nome é obrigatório").min(1).max(255),
    phone: z.string("Telefone é obrigatório").regex(/^\d{11}$/, "Telefone deve ter 11 dígitos").optional(),
    ...optionalAddressSchema,
});

export type CreateCustomerDto = z.infer<typeof CreateCustomerBodySchema>;

export const UpdateCustomerBodySchema = z.object({
    name: z.string("Nome é obrigatório").min(1).max(255).optional(),
    phone: z.string("Telefone é obrigatório").min(1).optional(),
    ...optionalAddressSchema,
});

export type UpdateCustomerDto = z.infer<typeof UpdateCustomerBodySchema>;

const optionalFilter = z
    .string()
    .trim()
    .max(255)
    .optional()
    .transform((value) => value || undefined);

export const FindAllCustomersQuerySchema = z.object({
    page: z.coerce.number("Página inválida").int("Página inválida").min(1, "Página inválida").default(1),
    limit: z.coerce.number("Limite inválido").int("Limite inválido").min(1, "Limite inválido").max(100, "Limite inválido").default(20),
    name: optionalFilter,
    phone: optionalFilter,
});

export type FindAllCustomersDto = z.infer<typeof FindAllCustomersQuerySchema>;
