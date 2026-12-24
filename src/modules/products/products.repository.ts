import { Injectable } from "@nestjs/common";
import { Prisma } from "../../database/generated/prisma/client.js";
import { PrismaService } from "../../database/prisma.service.js";
import { Product } from "./products.entities.js";

type UpdateProductData = Partial<Omit<Product, 'id' | 'created_at' | 'updated_at' | 'name'>>
type ProductRecord = Prisma.ProductGetPayload<{}>

export interface StockReservation {
    delivery_date: Date
    pickup_date: Date
    items: {
        product_id: Product['id']
        quantity: number
    }[]
}

@Injectable()
export class ProductsRepository {
    constructor(private readonly prisma: PrismaService) { }

    async findAll(tx: Prisma.TransactionClient = this.prisma) {
        const products = await tx.product.findMany({
            orderBy: {
                name: 'asc'
            }
        })
        return products.map(this.toEntity)
    }

    async findUnique(id: Product['id'], tx: Prisma.TransactionClient = this.prisma): Promise<Product | null> {
        const product = await tx.product.findUnique({
            where: {
                id,
            },
        })

        if (!product) {
            return null
        }

        return this.toEntity(product)
    }

    async findStockReservations(
        startDate?: Date,
        endDateExclusive?: Date,
        excludeOrderId?: string,
        tx: Prisma.TransactionClient = this.prisma,
    ): Promise<StockReservation[]> {
        const orders = await tx.order.findMany({
            where: {
                status: { not: "CANCELLED" },
                ...(startDate || endDateExclusive ? {
                    ...(endDateExclusive ? { delivery_date: { lt: endDateExclusive } } : {}),
                    ...(startDate ? { pickup_date: { gte: startDate } } : {}),
                } : {}),
                ...(excludeOrderId ? { id: { not: excludeOrderId } } : {}),
            },
            select: {
                delivery_date: true,
                pickup_date: true,
                items: {
                    select: {
                        product_id: true,
                        quantity: true,
                    },
                },
            },
        })

        return orders
    }

    async setQuantities(
        id: Product['id'],
        quantities: Pick<Product, 'stock' | 'disponible_stock'>,
        tx: Prisma.TransactionClient = this.prisma,
    ): Promise<Product> {
        const product = await tx.product.update({
            where: { id },
            data: quantities,
        })

        return this.toEntity(product)
    }

    async update(id: Product['id'], data: UpdateProductData, tx: Prisma.TransactionClient = this.prisma): Promise<Product> {
        const product = await tx.product.update({
            where: {
                id,
            },
            data,
        })

        return this.toEntity(product)
    }

    private toEntity(product: ProductRecord): Product {
        return {
            id: product.id,
            name: product.name,
            stock: product.stock,
            disponible_stock: product.disponible_stock,
            unit_price: product.unit_price.toNumber(),
            promocional_price: product.promocional_price?.toNumber() ?? null,
            created_at: product.created_at,
            updated_at: product.updated_at,
        }
    }
}
