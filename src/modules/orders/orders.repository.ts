import { Injectable } from "@nestjs/common";
import { Prisma } from "../../database/generated/prisma/client.js";
import { PrismaService } from "../../database/prisma.service.js";
import { ProductType } from "../products/products.entities.js";
import { Order, OrderItem, OrderPaymentMethod, OrderType } from "./orders.entities.js";

interface FindAllOrdersInput {
    page?: number
    limit?: number
    search?: string
    delivery_date?: Date
    pickup_date?: Date
    pickup_date_lte?: Date
    status?: OrderType | OrderType[]
    sort?: "asc" | "desc"
    sort_by?: "created_at" | "pickup_date"
}

interface CreateOrderInput {
    customer_id: string,
    delivery_date: Date,
    pickup_date: Date,
    status: OrderType,
    address: {
        street: string,
        district: string
        house_number: number | null,
        complement: string | null
    },
    payment_method: OrderPaymentMethod,
    total_price: number,
    observations?: string,
    items: CreateOrderItemInput[],
}

interface UpdateOrderInput {
    customer_id?: string,
    delivery_date?: Date,
    pickup_date?: Date,
    status?: OrderType,
    payment_method?: OrderPaymentMethod,
    total_price?: number,
    observations?: string,
    items?: CreateOrderItemInput[],
}

interface CreateOrderItemInput {
    product_id: ProductType,
    quantity: number,
    unit_price: number,
    subtotal: number,
}

interface UpdateOrderItemInput {
    product_id?: ProductType,
    quantity?: number,
    unit_price?: number,
    subtotal?: number,
}

@Injectable()
export class OrdersRepository {
    constructor(private readonly prisma: PrismaService) { }

    async findAll({
        page = 1,
        limit = 20,
        search = "",
        status,
        delivery_date,
        pickup_date,
        pickup_date_lte,
        sort = "desc",
        sort_by = "created_at",
    }: FindAllOrdersInput) {

        const where: Prisma.OrderWhereInput = {
            ...(status ? {
                status: Array.isArray(status) ? { in: status } : status,
            } : undefined),
            ...(delivery_date ? { delivery_date } : undefined),
            ...(pickup_date ? { pickup_date } : undefined),
            ...(pickup_date_lte ? { pickup_date: { lte: pickup_date_lte } } : undefined),
            ...(search ? {
                OR: [
                    { customer: { name: { contains: search, mode: "insensitive" } } },
                    { customer: { phone: { contains: search, mode: "insensitive" } } },
                ],
            } : undefined),
        }

        const [orders, total] = await Promise.all([
            this.prisma.order.findMany({
                where,
                orderBy: sort_by === "pickup_date"
                    ? [{ pickup_date: sort }, { created_at: "asc" }]
                    : { created_at: sort },
                skip: (page - 1) * limit,
                take: limit,
                include: {
                    customer: {
                        select: {
                            id: true,
                            name: true,
                            phone: true,
                            street: true,
                            house_number: true,
                            complement: true,
                            district: true,
                        },
                    },
                    items: {
                        select: {
                            id: true,
                            quantity: true,
                            product: {
                                select: {
                                    name: true,
                                    id: true
                                }
                            }
                        }
                    }
                }
            }),
            this.prisma.order.count({ where }),
        ])

        return {
            orders: orders.map(order => ({
                ...order,
                street: order.street,
                house_number: order.house_number,
                complement: order.complement,
                district: order.district,
                items: order.items.map((item) => (
                    {
                        type: item.product.id,
                        quantity: item.quantity,
                    }
                )),
                total_price: order.total_price.toNumber(),

            })),
            pagination: {
                total,
                page,
                limit,
            }
        }
    }

    async findOne(id: Order['id']) {
        const order = await this.prisma.order.findUnique({
            where: {
                id,
            },
            include: {
                customer: {
                    select: {
                        name: true,
                        phone: true,
                        street: true,
                        house_number: true,
                        complement: true,
                        district: true,
                    }
                },
                items: {
                    select: {
                        product_id: true,
                        quantity: true,
                        unit_price: true,
                        subtotal: true,
                        product: {
                            select: {
                                name: true,
                            },
                        },
                    }
                }
            }
        })

        if (!order) {
            return null
        }

        return {
            ...order,
            total_price: order.total_price.toNumber(),
            items: order.items.map(item => ({
                ...item,
                subtotal: item.subtotal.toNumber(),
                unit_price: item.unit_price.toNumber(),
            })),
        }
    }

    async create({
        customer_id,
        delivery_date,
        pickup_date,
        status,
        payment_method,
        total_price,
        observations,
        items,
        address
    }: CreateOrderInput, tx: Prisma.TransactionClient = this.prisma) {
        const order = await tx.order.create({
            data: {
                customer_id,
                delivery_date,
                pickup_date,
                status,
                district: address.district,
                house_number: address.house_number ?? null,

                street: address.street,
                complement: address.complement ?? null,
                payment_method,
                total_price,
                observations: observations ?? null,
                items: {
                    create: items.map((item) => ({
                        product_id: item.product_id,
                        quantity: item.quantity,
                        unit_price: item.unit_price,
                        subtotal: item.subtotal,
                    })),
                },
            },
        })

        return order
    }

    async update(id: Order['id'], {
        customer_id,
        delivery_date,
        pickup_date,
        status,
        payment_method,
        total_price,
        observations,
        items,
    }: UpdateOrderInput, tx: Prisma.TransactionClient = this.prisma) {
        const order = await tx.order.update({
            where: {
                id,
            },
            data: {
                customer_id,
                delivery_date,
                pickup_date,
                status,
                payment_method,
                total_price,
                observations,
                ...(items ? {
                    items: {
                        deleteMany: {},
                        create: items.map((item) => ({
                            product_id: item.product_id,
                            quantity: item.quantity,
                            unit_price: item.unit_price,
                            subtotal: item.subtotal,
                        })),
                    },
                } : {}),
            },
        })

        return order
    }

    async updateDeliveredOrdersDueForPickup(pickupDateBefore: Date) {
        return this.prisma.order.updateMany({
            where: {
                status: "DELIVERED",
                pickup_date: { lt: pickupDateBefore },
            },
            data: {
                status: "PENDING_PICKUP",
            },
        })
    }

    async delete(id: Order['id']) {
        await this.prisma.order.delete({
            where: {
                id,
            },
        })
    }

    async createItem(order_id: Order['id'], {
        product_id,
        quantity,
        unit_price,
        subtotal,
    }: CreateOrderItemInput) {
        const item = await this.prisma.orderItem.create({
            data: {
                order_id,
                product_id,
                quantity,
                unit_price,
                subtotal,
            },
        })

        return item
    }

    async updateItem(item_id: OrderItem['id'], {
        product_id,
        quantity,
        unit_price,
        subtotal,
    }: UpdateOrderItemInput) {
        const item = await this.prisma.orderItem.update({
            where: {
                id: item_id,
            },
            data: {
                product_id,
                quantity,
                unit_price,
                subtotal,
            },
        })

        return item
    }

    async deleteItem(item_id: OrderItem['id']) {
        await this.prisma.orderItem.delete({
            where: {
                id: item_id,
            },
        })
    }
}