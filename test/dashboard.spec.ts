import { Test } from "@nestjs/testing"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { DashboardQuerySchema } from "../src/modules/dashboard/dashboard.dto.js"
import { DashboardRepository } from "../src/modules/dashboard/dashboard.repository.js"
import { DashboardService } from "../src/modules/dashboard/dashboard.service.js"

describe("Dashboard", () => {
    let dashboardRepository: {
        countOrders: ReturnType<typeof vi.fn>
        findActionOrders: ReturnType<typeof vi.fn>
        sumRevenue: ReturnType<typeof vi.fn>
        findLowStock: ReturnType<typeof vi.fn>
    }

    beforeEach(() => {
        vi.useFakeTimers()
        vi.setSystemTime(new Date("2026-06-18T12:00:00.000Z"))
        dashboardRepository = {
            countOrders: vi.fn()
                .mockResolvedValueOnce(3)
                .mockResolvedValueOnce(4)
                .mockResolvedValueOnce(2)
                .mockResolvedValueOnce(5),
            findActionOrders: vi.fn().mockResolvedValue([]),
            sumRevenue: vi.fn().mockResolvedValue(125),
            findLowStock: vi.fn().mockResolvedValue([]),
        }
    })

    afterEach(() => {
        vi.useRealTimers()
    })

    it("validates month and year as a pair", () => {
        expect(DashboardQuerySchema.safeParse({ month: "2", year: "2024" }).success).toBe(true)
        expect(DashboardQuerySchema.safeParse({ month: "2" }).success).toBe(false)
        expect(DashboardQuerySchema.safeParse({ month: "13", year: "2024" }).success).toBe(false)
    })

    it("filters all order and revenue metrics to the selected month", async () => {
        const moduleRef = await Test.createTestingModule({
            providers: [
                DashboardService,
                { provide: DashboardRepository, useValue: dashboardRepository },
            ],
        }).compile()

        const service = moduleRef.get(DashboardService)
        const dashboard = await service.getDashboard({ month: 2, year: 2024 })
        const start = new Date("2024-02-01T00:00:00.000Z")
        const end = new Date("2024-03-01T00:00:00.000Z")

        expect(dashboard.period).toEqual({ month: 2, year: 2024 })
        expect(dashboard.summary).toEqual({
            deliveries: 3,
            pending_pickups: 4,
            overdue_pickups: 2,
            active_orders: 5,
            revenue: 125,
        })
        expect(dashboardRepository.countOrders).toHaveBeenNthCalledWith(1, {
            status: "PENDING_DELIVERY",
            delivery_date: { gte: start, lt: end },
        })
        expect(dashboardRepository.countOrders).toHaveBeenNthCalledWith(2, {
            status: { in: ["DELIVERED", "PENDING_PICKUP"] },
            pickup_date: { gte: start, lt: end },
        })
        expect(dashboardRepository.countOrders).toHaveBeenNthCalledWith(3, {
            status: { in: ["DELIVERED", "PENDING_PICKUP"] },
            pickup_date: { gte: start, lt: end },
        })
        expect(dashboardRepository.countOrders).toHaveBeenNthCalledWith(4, {
            status: { in: ["PENDING_DELIVERY", "DELIVERED", "PENDING_PICKUP"] },
            created_at: { gte: start, lt: end },
        })
        expect(dashboardRepository.sumRevenue).toHaveBeenCalledWith(start, end)

        await moduleRef.close()
    })
})
