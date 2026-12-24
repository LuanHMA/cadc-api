import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { Prisma } from "../../database/generated/prisma/client.js";
import { PrismaService } from "../../database/prisma.service.js";
import { CustomersService } from "../customers/customers.service.js";
import { ProductStockItemDto, StockMovementDto } from "../products/products.dto.js";
import { ProductsService } from "../products/products.service.js";
import { CreateOrderDto, CreatePendingOrderDto, FindAllOrdersDto, UpdateOrderDto } from "./orders.dto.js";
import { Order } from "./orders.entities.js";
import { OrdersRepository } from "./orders.repository.js";

@Injectable()
export class OrderService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly ordersRepository: OrdersRepository,
        private readonly customersService: CustomersService,
        private readonly productsService: ProductsService
    ) { }

    async findAll(data: Omit<FindAllOrdersDto, "status"> & {
        status?: FindAllOrdersDto["status"] | Order["status"][]
        pickup_date_lte?: Date
        sort_by?: "created_at" | "pickup_date"
    }) {
        const orders = await this.ordersRepository.findAll(data)
        return orders
    }

    async findOne(id: Order['id']) {
        const order = await this.ordersRepository.findOne(id)

        if (!order) {
            throw new NotFoundException('Ordem não encontrada')
        }

        return order
    }

    async create(data: CreateOrderDto) {
        await this.customersService.findUnique(data.customer_id) // Verifica se o cliente existe

        return this.prisma.$transaction(async tx => {
            const stockItems = this.toStockMovements(data.items)
            await this.productsService.validateStockAvailability(
                stockItems,
                data.delivery_date,
                data.pickup_date,
                tx,
            )
            const productItems = await this.productsService.loadStockItems(stockItems, tx)

            const order = await this.createPendingOrder({
                order: data,
                totalPrice: this.calculateTotalPrice(productItems),
                productItems,
            }, tx)

            await this.productsService.refreshAvailableStock(tx)
            return order
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
    }

    async updateOne(id: Order['id'], data: UpdateOrderDto) {
        const order = await this.ordersRepository.findOne(id)

        if (!order) {
            throw new NotFoundException('Pedido não encontrado')
        }

        if (data.customer_id) {
            await this.customersService.findUnique(data.customer_id)
        }

        const nextStatus = data.status ?? order.status
        const willHoldStock = this.reservesStock(nextStatus)
        const itemsChanged = data.items !== undefined

        const currentItems = order.items.map(item => ({ id: item.product_id, quantity: item.quantity }))
        const nextItems = data.items ? this.toStockMovements(data.items) : currentItems
        const nextDeliveryDate = data.delivery_date ?? order.delivery_date
        const nextPickupDate = data.pickup_date ?? order.pickup_date

        if (nextPickupDate < nextDeliveryDate) {
            throw new BadRequestException('A data de retirada deve ser igual ou posterior à data de entrega')
        }

        await this.prisma.$transaction(async tx => {
            if (willHoldStock) {
                await this.productsService.validateStockAvailability(
                    nextItems,
                    nextDeliveryDate,
                    nextPickupDate,
                    tx,
                    id,
                )
            }

            let productItems: ProductStockItemDto[] | undefined

            if (itemsChanged) {
                productItems = await this.productsService.loadStockItems(nextItems, tx)
            }

            await this.ordersRepository.update(id, {
                customer_id: data.customer_id,
                delivery_date: data.delivery_date,
                pickup_date: data.pickup_date,
                status: data.status,
                payment_method: data.payment_method,
                observations: data.observations,
                total_price: productItems ? this.calculateTotalPrice(productItems) : undefined,
                items: productItems ? this.toOrderItems(productItems) : undefined,
            }, tx)
            await this.productsService.refreshAvailableStock(tx)
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })

        return this.findOne(id)
    }

    async findDeliveryToday() {
        const now = new Date()

        const orderDate = new Date(
            Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
        )

        const deliveryToday = await this.findAll({
            delivery_date: orderDate,
            status: "PENDING_DELIVERY"
        })

        return deliveryToday
    }

    async findPendingPickupsUntilToday(data: { page?: number, limit?: number } = {}) {
        const now = new Date()

        const endOfToday = new Date(
            Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999)
        )

        return this.findAll({
            page: data.page,
            limit: data.limit,
            pickup_date_lte: endOfToday,
            status: ["DELIVERED", "PENDING_PICKUP"],
            sort_by: "pickup_date",
            sort: "asc",
        })
    }

    @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
    async updateDeliveredOrdersDueForPickup() {
        const now = new Date()
        const pickupDateBefore = new Date(
            Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)
        )

        const updatedOrders = await this.ordersRepository.updateDeliveredOrdersDueForPickup(pickupDateBefore)
        await this.productsService.refreshAvailableStock()
        return updatedOrders
    }

    private reservesStock(status: Order['status']) {
        return status !== "CANCELLED"
    }

    private toStockMovements(items: CreateOrderDto['items']): StockMovementDto[] {
        return items.map(item => ({ id: item.product_id, quantity: item.qtd }))
    }

    private toOrderItems(productItems: ProductStockItemDto[]) {
        return productItems.map(({ product, quantity }) => ({
            product_id: product.id,
            quantity,
            unit_price: product.unit_price,
            subtotal: product.unit_price * quantity,
        }))
    }

    private async createPendingOrder({ order, totalPrice, productItems }: CreatePendingOrderDto, tx: Prisma.TransactionClient) {
        const pendingOrder = await this.ordersRepository.create({
            ...order,
            address: {
                ...order.address,
                house_number: order.address.house_number ?? null,
            },
            status: "PENDING_DELIVERY",
            total_price: totalPrice,
            items: this.toOrderItems(productItems),
        }, tx)

        return pendingOrder
    }

    private calculateTotalPrice(products: ProductStockItemDto[]) {
        return products.reduce((acc, p) => acc + p.product.unit_price * p.quantity, 0)
    }
}
