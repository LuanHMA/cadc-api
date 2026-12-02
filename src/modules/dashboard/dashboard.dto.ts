import z from "zod"

export const DashboardQuerySchema = z.object({
    month: z.coerce.number("Mês inválido")
        .int("Mês inválido")
        .min(1, "Mês inválido")
        .max(12, "Mês inválido")
        .optional()
        .describe("Mês do dashboard (1 a 12)"),
    year: z.coerce.number("Ano inválido")
        .int("Ano inválido")
        .min(1000, "Ano inválido")
        .max(9999, "Ano inválido")
        .optional()
        .describe("Ano do dashboard"),
}).strict().refine(
    ({ month, year }) => (month === undefined) === (year === undefined),
    {
        message: "Mês e ano devem ser informados juntos",
        path: ["month"],
    },
)

export type DashboardQueryDto = z.infer<typeof DashboardQuerySchema>
