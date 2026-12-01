import { Controller, Delete, Get, Post, Put } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { CreatedOrderResponseSchema, OrderDetailResponseSchema, OrderListResponseSchema } from "../swagger/response.schemas.js";
import { ApiDoc, ApiProtected, ZodBody, ZodParam, ZodQuery } from "../swagger/zod-openapi.js";
import { CreateOrderBodySchema, FindAllOrdersQuerySchema, OrderIdSchema, PendingPickupsUntilTodayQuerySchema, UpdateOrderBodySchema, type CreateOrderDto, type FindAllOrdersDto, type OrderIdDto, type PendingPickupsUntilTodayQueryDto, type UpdateOrderDto } from "./orders.dto.js";
import { OrderService } from "./orders.service.js";
import { Public } from "../auth/decorators/public.decorator.js";

@ApiTags('Pedidos')
@ApiProtected()
@Controller('orders')
export class OrdersController {
    constructor(private readonly orderService: OrderService) { }

    @Get()
    @ApiDoc({
        summary: 'Listar pedidos',
        ok: [OrderListResponseSchema, 'Pedidos encontrados. status e payment_method são enums.'],
    })

    async findAll(@ZodQuery(FindAllOrdersQuerySchema) query: FindAllOrdersDto) {
        const data = await this.orderService.findAll(query)
        return { message: 'Pedidos encontrados com sucesso', orders: data.orders, pagination: data.pagination }
    }

    @Get('delivery-today')
    @ApiDoc({
        summary: 'Buscar pedidos para entregar no dia de hoje.',
        ok: [OrderListResponseSchema, 'Pedidos encontrados'],

    })
    async findDeliveryOrdersToday() {
        const deliveryOrders = await this.orderService.findDeliveryToday()

        return {
            message: "Entregas de hoje listadas com sucesso!",
            orders: deliveryOrders.orders,
            pagination: deliveryOrders.pagination
        }
    }

    @Get("pickup-today")
    @ApiDoc({
        summary: 'Buscar pedidos pendentes de retirada até hoje.',
        description: 'Lista pedidos entregues ou aguardando retirada, com data de retirada até o dia atual.',
        ok: [OrderListResponseSchema, 'Pedidos encontrados'],

    })
    async findPendingPickupsUntilToday(@ZodQuery(PendingPickupsUntilTodayQuerySchema) query: PendingPickupsUntilTodayQueryDto) {
        const pendingPickups = await this.orderService.findPendingPickupsUntilToday(query)

        console.log(pendingPickups)

        return {
            message: "Pedidos pendentes de retirada até hoje listados com sucesso!",
            orders: pendingPickups.orders,
            pagination: pendingPickups.pagination,
        }
    }

    @Get(':id')
    @ApiDoc({
        summary: 'Buscar pedido',
        ok: [OrderDetailResponseSchema, 'Pedido encontrado. status, payment_method e product_id dos itens são enums.'],
        notFound: 'Pedido não encontrado',
    })
    async findOne(@ZodParam('id', OrderIdSchema) id: OrderIdDto) {
        const order = await this.orderService.findOne(id)
        return { message: 'Pedido encontrado com sucesso', order }
    }

    @Post()
    @ApiDoc({
        summary: 'Criar pedido',
        description: 'O pedido é criado com status PENDING_DELIVERY.',
        created: CreatedOrderResponseSchema,
        badRequest: 'Body inválido ou estoque insuficiente',
        notFound: 'Cliente ou produto não encontrado',
    })
    async create(@ZodBody(CreateOrderBodySchema) body: CreateOrderDto) {
        const order = await this.orderService.create(body)
        return { message: 'Pedido criado com sucesso', order }
    }

    @Put(':id')
    @ApiDoc({
        summary: 'Atualizar pedido',
        ok: OrderDetailResponseSchema,
        badRequest: 'Body inválido ou estoque insuficiente',
        notFound: 'Pedido, cliente ou produto não encontrado',
    })
    async update(
        @ZodParam('id', OrderIdSchema) id: OrderIdDto,
        @ZodBody(UpdateOrderBodySchema) body: UpdateOrderDto
    ) {
        const order = await this.orderService.updateOne(id, body)
        return { message: 'Pedido atualizado com sucesso', order }
    }


}
