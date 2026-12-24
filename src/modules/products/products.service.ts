import { BadRequestException, Injectable, NotFoundException, OnModuleInit } from "@nestjs/common";
import { Prisma } from "../../database/generated/prisma/client.js";
import { PrismaService } from "../../database/prisma.service.js";
import {
    ProductStockItemDto,
    StockMovementDto,
    UpdateKitStockDto,
    UpdateProductDto,
} from "./products.dto.js";
import { Product, ProductType } from "./products.entities.js";
import { ProductsRepository, StockReservation } from "./products.repository.js";

const KIT_COMPOSITION: UpdateKitStockDto[] = [
    { id: "TABLE", quantity: 1 },
    { id: "CHAIR", quantity: 4 },
]

const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000

@Injectable()
export class ProductsService implements OnModuleInit {
    constructor(
        private readonly prisma: PrismaService,
        private readonly productsRepository: ProductsRepository
    ) { }

    async onModuleInit() {
        await this.refreshAvailableStock()
    }

    async findUnique(id: Product['id']) {
        const product = await this.productsRepository.findUnique(id)

        if (!product) {
            throw new NotFoundException('Produto não encontrado')
        }

        return product
    }

    async findAll() {
        return this.productsRepository.findAll()
    }

    async getStockCalendar(month: number, year: number) {
        const monthStart = new Date(Date.UTC(year, month - 1, 1))
        const monthEnd = new Date(Date.UTC(year, month, 1))
        const [products, reservations] = await Promise.all([
            this.productsRepository.findAll(),
            this.productsRepository.findStockReservations(monthStart, monthEnd),
        ])
        const dayCount = new Date(Date.UTC(year, month, 0)).getUTCDate()
        const calendarProducts = products.map(product => ({
            id: product.id,
            name: product.name,
            stock: product.stock,
            days: [] as { date: string, disponible_stock: number }[],
        }))

        for (let day = 1; day <= dayCount; day++) {
            const date = new Date(Date.UTC(year, month - 1, day))
            const reserved = this.reservedQuantitiesForDay(reservations, this.toDayNumber(date))
            const available = this.calculateAvailableQuantities(products, reserved)
            const dateLabel = date.toISOString().slice(0, 10)

            for (const product of calendarProducts) {
                product.days.push({
                    date: dateLabel,
                    disponible_stock: available.get(product.id) ?? 0,
                })
            }
        }

        return { month, year, products: calendarProducts }
    }

    async update(id: Product['id'], data: UpdateProductDto) {
        if (id === "KIT" && data.stock !== undefined) {
            throw new BadRequestException('O estoque do KIT é calculado a partir das mesas e cadeiras')
        }

        return this.prisma.$transaction(async tx => {
            const { stock, ...prices } = data
            let product = await this.productsRepository.findUnique(id, tx)

            if (!product) {
                throw new NotFoundException('Produto não encontrado')
            }

            if (stock !== undefined) {
                product = await this.applyTotalStock(product, stock, tx)
            }

            if (Object.keys(prices).length > 0) {
                product = await this.productsRepository.update(id, prices, tx)
            }

            const kit = await this.refreshAvailableStock(tx)
            product = (await this.productsRepository.findUnique(id, tx))!

            return id === "KIT" ? [product] : [product, kit]
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
    }

    async validateStockAvailability(
        items: StockMovementDto[],
        deliveryDate: Date,
        pickupDate: Date,
        tx: Prisma.TransactionClient,
        excludeOrderId?: string,
    ) {
        const firstDay = this.toDayNumber(deliveryDate)
        const lastDay = this.toDayNumber(pickupDate)

        if (lastDay < firstDay) {
            throw new BadRequestException('A data de retirada deve ser igual ou posterior à data de entrega')
        }

        const startDate = new Date(firstDay * DAY_IN_MILLISECONDS)
        const endDateExclusive = new Date((lastDay + 1) * DAY_IN_MILLISECONDS)
        const [products, reservations] = await Promise.all([
            this.productsRepository.findAll(tx),
            this.productsRepository.findStockReservations(startDate, endDateExclusive, excludeOrderId, tx),
        ])
        const productById = new Map(products.map(product => [product.id, product]))
        const requested = this.aggregateQuantities(this.expandKitToComponents(items))

        for (const id of requested.keys()) {
            if (!productById.has(id)) {
                throw new NotFoundException('Produto não encontrado')
            }
        }

        for (let day = firstDay; day <= lastDay; day++) {
            const reserved = this.reservedQuantitiesForDay(reservations, day)

            for (const [id, quantity] of requested) {
                const product = productById.get(id)!
                const occupied = (reserved.get(id) ?? 0) + quantity

                if (occupied > product.stock) {
                    throw new BadRequestException(
                        `Estoque insuficiente para o produto ${product.name} na data ${this.formatDay(day)}`,
                    )
                }
            }
        }
    }

    async loadStockItems(items: StockMovementDto[], tx?: Prisma.TransactionClient): Promise<ProductStockItemDto[]> {
        const stockItems: ProductStockItemDto[] = []

        for (const { id, quantity } of items) {
            const product = await this.productsRepository.findUnique(id, tx)

            if (!product) {
                throw new NotFoundException('Produto não encontrado')
            }

            stockItems.push({ product, quantity })
        }

        return stockItems
    }

    async refreshAvailableStock(tx?: Prisma.TransactionClient): Promise<Product> {
        if (!tx) {
            return this.prisma.$transaction(transaction => this.refreshAvailableStock(transaction))
        }

        const today = new Date()
        const todayStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()))
        const tomorrow = new Date(todayStart.getTime() + DAY_IN_MILLISECONDS)
        const [products, reservations] = await Promise.all([
            this.productsRepository.findAll(tx),
            this.productsRepository.findStockReservations(todayStart, tomorrow, undefined, tx),
        ])
        const reserved = this.reservedQuantitiesForDay(reservations, this.toDayNumber(todayStart))
        const available = this.calculateAvailableQuantities(products, reserved)

        for (const product of products) {
            const nextAvailable = available.get(product.id) ?? 0
            const nextStock = product.id === "KIT"
                ? this.countCompleteKits([
                    { id: "TABLE", quantity: products.find(item => item.id === "TABLE")?.stock ?? 0 },
                    { id: "CHAIR", quantity: products.find(item => item.id === "CHAIR")?.stock ?? 0 },
                ])
                : product.stock

            if (product.disponible_stock !== nextAvailable || product.stock !== nextStock) {
                await this.productsRepository.setQuantities(product.id, {
                    stock: nextStock,
                    disponible_stock: nextAvailable,
                }, tx)
            }
        }

        const kit = await this.productsRepository.findUnique("KIT", tx)

        if (!kit) {
            throw new NotFoundException('Produto não encontrado')
        }

        return kit
    }

    private async applyTotalStock(current: Product, stock: number, tx: Prisma.TransactionClient) {
        const now = new Date()
        const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
        const reservations = await this.productsRepository.findStockReservations(todayStart, undefined, undefined, tx)
        const maxReserved = this.maxReservedQuantities(reservations).get(current.id) ?? 0

        if (stock < maxReserved) {
            throw new BadRequestException('O estoque total não pode ser menor que a quantidade reservada em algum período')
        }

        return this.productsRepository.setQuantities(current.id, {
            stock,
            disponible_stock: current.disponible_stock,
        }, tx)
    }

    private calculateAvailableQuantities(products: Product[], reserved: Map<ProductType, number>) {
        const availability = new Map<ProductType, number>()

        for (const product of products) {
            if (product.id !== "KIT") {
                availability.set(product.id, Math.max(0, product.stock - (reserved.get(product.id) ?? 0)))
            }
        }

        const kitAvailable = this.countCompleteKits([
            { id: "TABLE", quantity: availability.get("TABLE") ?? 0 },
            { id: "CHAIR", quantity: availability.get("CHAIR") ?? 0 },
        ])
        availability.set("KIT", kitAvailable)

        return availability
    }

    private reservedQuantitiesForDay(reservations: StockReservation[], day: number) {
        const reservationsForDay: StockMovementDto[] = []

        for (const reservation of reservations) {
            const deliveryDay = this.toDayNumber(reservation.delivery_date)
            const pickupDay = this.toDayNumber(reservation.pickup_date)

            if (deliveryDay <= day && pickupDay >= day) {
                reservationsForDay.push(...reservation.items.map(item => ({
                    id: item.product_id,
                    quantity: item.quantity,
                })))
            }
        }

        return this.aggregateQuantities(this.expandKitToComponents(reservationsForDay))
    }

    private maxReservedQuantities(reservations: StockReservation[]) {
        const events = new Map<ProductType, { day: number, quantity: number }[]>()

        for (const reservation of reservations) {
            const start = this.toDayNumber(reservation.delivery_date)
            const end = this.toDayNumber(reservation.pickup_date)

            if (end < start) {
                continue
            }

            const components = this.expandKitToComponents(reservation.items.map(item => ({
                id: item.product_id,
                quantity: item.quantity,
            })))

            for (const { id, quantity } of components) {
                const productEvents = events.get(id) ?? []
                productEvents.push(
                    { day: start, quantity },
                    { day: end + 1, quantity: -quantity },
                )
                events.set(id, productEvents)
            }
        }

        const maximums = new Map<ProductType, number>()

        for (const [id, productEvents] of events) {
            productEvents.sort((left, right) => left.day - right.day)
            let current = 0
            let maximum = 0

            for (let index = 0; index < productEvents.length;) {
                const day = productEvents[index].day
                let change = 0

                while (index < productEvents.length && productEvents[index].day === day) {
                    change += productEvents[index].quantity
                    index++
                }

                current += change
                maximum = Math.max(maximum, current)
            }

            maximums.set(id, maximum)
        }

        return maximums
    }

    private aggregateQuantities(items: StockMovementDto[]) {
        const quantities = new Map<ProductType, number>()

        for (const { id, quantity } of items) {
            quantities.set(id, (quantities.get(id) ?? 0) + quantity)
        }

        return quantities
    }

    private expandKitToComponents(items: StockMovementDto[]): StockMovementDto[] {
        return items.flatMap(({ id, quantity }) => {
            if (id === "KIT") {
                return KIT_COMPOSITION.map(component => ({ id: component.id, quantity: component.quantity * quantity }))
            }

            return [{ id, quantity }]
        })
    }

    private countCompleteKits(products: UpdateKitStockDto[]) {
        const stockById = new Map(products.map(({ id, quantity }) => [id, quantity]))

        return Math.min(
            ...KIT_COMPOSITION.map(({ id, quantity }) =>
                Math.floor((stockById.get(id) ?? 0) / quantity)
            ),
        )
    }

    private toDayNumber(date: Date) {
        return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / DAY_IN_MILLISECONDS
    }

    private formatDay(day: number) {
        return new Date(day * DAY_IN_MILLISECONDS).toISOString().slice(0, 10)
    }
}
