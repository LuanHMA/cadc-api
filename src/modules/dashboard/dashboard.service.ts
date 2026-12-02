import { Injectable } from "@nestjs/common"
import { DashboardRepository } from "./dashboard.repository.js"
import type { DashboardData } from "./dashboard.entities.js"
import type { DashboardQueryDto } from "./dashboard.dto.js"

@Injectable()
export class DashboardService {
    constructor(private readonly dashboardRepository: DashboardRepository) {}

    async getDashboard({ month, year }: DashboardQueryDto = {}): Promise<DashboardData> {
        const now = new Date()
        const selectedMonth = month ?? now.getUTCMonth() + 1
        const selectedYear = year ?? now.getUTCFullYear()
        const monthStart = new Date(Date.UTC(
            selectedYear,
            selectedMonth - 1,
            1,
        ))
        const monthEnd = new Date(Date.UTC(
            selectedYear,
            selectedMonth,
            1,
        ))
        const todayStart = new Date(Date.UTC(
            now.getUTCFullYear(),
            now.getUTCMonth(),
            now.getUTCDate(),
        ))
        const overduePeriodEnd = todayStart < monthEnd ? todayStart : monthEnd

        const [
            deliveriesCount,
            deliveries,
            pendingPickupsCount,
            pendingPickups,
            overduePickupsCount,
            activeOrders,
            revenue,
            lowStock,
        ] = await Promise.all([
            this.dashboardRepository.countOrders({
                status: "PENDING_DELIVERY",
                delivery_date: { gte: monthStart, lt: monthEnd },
            }),
            this.dashboardRepository.findActionOrders({
                status: "PENDING_DELIVERY",
                delivery_date: { gte: monthStart, lt: monthEnd },
            }),
            this.dashboardRepository.countOrders({
                status: { in: ["DELIVERED", "PENDING_PICKUP"] },
                pickup_date: { gte: monthStart, lt: monthEnd },
            }),
            this.dashboardRepository.findActionOrders({
                status: { in: ["DELIVERED", "PENDING_PICKUP"] },
                pickup_date: { gte: monthStart, lt: monthEnd },
            }),
            this.dashboardRepository.countOrders({
                status: { in: ["DELIVERED", "PENDING_PICKUP"] },
                pickup_date: { gte: monthStart, lt: overduePeriodEnd },
            }),
            this.dashboardRepository.countOrders({
                status: { in: ["PENDING_DELIVERY", "DELIVERED", "PENDING_PICKUP"] },
                created_at: { gte: monthStart, lt: monthEnd },
            }),
            this.dashboardRepository.sumRevenue(monthStart, monthEnd),
            this.dashboardRepository.findLowStock(2),
        ])

        return {
            period: {
                month: selectedMonth,
                year: selectedYear,
            },
            summary: {
                deliveries: deliveriesCount,
                pending_pickups: pendingPickupsCount,
                overdue_pickups: overduePickupsCount,
                active_orders: activeOrders,
                revenue,
            },
            deliveries,
            pending_pickups: pendingPickups,
            low_stock: lowStock,
        }
    }
}
