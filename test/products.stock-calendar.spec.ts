import { BadRequestException } from "@nestjs/common"
import { describe, expect, it, vi } from "vitest"
import { Prisma } from "../src/database/generated/prisma/client.js"
import type { PrismaService } from "../src/database/prisma.service.js"
import { Product } from "../src/modules/products/products.entities.js"
import { ProductsRepository, StockReservation } from "../src/modules/products/products.repository.js"
import { ProductsService } from "../src/modules/products/products.service.js"

const products: Product[] = [
    { id: "TABLE", name: "Mesa", stock: 20, disponible_stock: 20, unit_price: 10, promocional_price: null, created_at: new Date(), updated_at: new Date() },
    { id: "CHAIR", name: "Cadeira", stock: 100, disponible_stock: 100, unit_price: 2, promocional_price: null, created_at: new Date(), updated_at: new Date() },
    { id: "KIT", name: "Kit", stock: 20, disponible_stock: 20, unit_price: 18, promocional_price: null, created_at: new Date(), updated_at: new Date() },
]

const rental: StockReservation = {
    delivery_date: new Date("2026-12-24T00:00:00.000Z"),
    pickup_date: new Date("2026-12-25T00:00:00.000Z"),
    items: [{ product_id: "CHAIR", quantity: 50 }],
}

function createService(reservations: StockReservation[]) {
    const repository = {
        findAll: vi.fn().mockResolvedValue(products),
        findStockReservations: vi.fn().mockResolvedValue(reservations),
    }

    return {
        service: new ProductsService(
            {} as PrismaService,
            repository as unknown as ProductsRepository,
        ),
        repository,
    }
}

describe("Products stock calendar", () => {
    it("allows bookings when earlier rentals have returned before the requested period", async () => {
        const { service } = createService([rental])

        await expect(service.validateStockAvailability(
            [{ id: "CHAIR", quantity: 60 }],
            new Date("2026-12-26T00:00:00.000Z"),
            new Date("2026-12-26T00:00:00.000Z"),
            {} as Prisma.TransactionClient,
        )).resolves.toBeUndefined()
    })

    it("rejects a booking that exceeds stock on any day of its rental period", async () => {
        const { service } = createService([rental])

        await expect(service.validateStockAvailability(
            [{ id: "CHAIR", quantity: 60 }],
            new Date("2026-12-25T00:00:00.000Z"),
            new Date("2026-12-26T00:00:00.000Z"),
            {} as Prisma.TransactionClient,
        )).rejects.toBeInstanceOf(BadRequestException)
    })

    it("reports daily kit availability and restores stock the day after pickup", async () => {
        const { service, repository } = createService([{
            delivery_date: rental.delivery_date,
            pickup_date: rental.pickup_date,
            items: [{ product_id: "KIT", quantity: 5 }],
        }])

        const calendar = await service.getStockCalendar(12, 2026)
        const kit = calendar.products.find(product => product.id === "KIT")!

        expect(kit.days.find(day => day.date === "2026-12-24")?.disponible_stock).toBe(15)
        expect(kit.days.find(day => day.date === "2026-12-25")?.disponible_stock).toBe(15)
        expect(kit.days.find(day => day.date === "2026-12-26")?.disponible_stock).toBe(20)
        expect(repository.findStockReservations).toHaveBeenCalledWith(
            new Date("2026-12-01T00:00:00.000Z"),
            new Date("2027-01-01T00:00:00.000Z"),
        )
    })
})
