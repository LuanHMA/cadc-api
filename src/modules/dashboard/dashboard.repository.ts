import { Injectable } from "@nestjs/common"
import { Prisma } from "../../database/generated/prisma/client.js"
import { PrismaService } from "../../database/prisma.service.js"

@Injectable()
export class DashboardRepository {
    constructor(private readonly prisma: PrismaService) {}

    async countOrders(where: Prisma.OrderWhereInput) {
        return this.prisma.order.count({ where })
    }

    async sumRevenue(start: Date, end: Date) {
        const result = await this.prisma.order.aggregate({
            where: {
                status: "COMPLETED",
                created_at: { gte: start, lt: end },
            },
            _sum: { total_price: true },
        })

        return result._sum.total_price?.toNumber() ?? 0
    }

    async findActionOrders(where: Prisma.OrderWhereInput) {
        const orders = await this.prisma.order.findMany({
            where,
            take: 10,
            orderBy: [
                { delivery_date: "asc" },
                { pickup_date: "asc" },
            ],
            select: {
                id: true,
                delivery_date: true,
                pickup_date: true,
                customer: {
                    select: { name: true },
                },
            },
        })

        return orders.map(order => ({
            id: order.id,
            customer_name: order.customer.name,
            delivery_date: order.delivery_date,
            pickup_date: order.pickup_date,
        }))
    }

    async findLowStock(limit: number) {
        const products = await this.prisma.product.findMany({
            where: { disponible_stock: { lte: limit } },
            orderBy: { disponible_stock: "asc" },
        })

        return products.map(product => ({
            id: product.id,
            name: product.name,
            available: product.disponible_stock,
        }))
    }
}
