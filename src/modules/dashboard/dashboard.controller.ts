import { Controller, Get } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { ApiDoc, ApiProtected, ZodQuery } from "../swagger/zod-openapi.js";
import { DashboardService } from "./dashboard.service.js";
import { Public } from "../auth/decorators/public.decorator.js";
import { DashboardQuerySchema, type DashboardQueryDto } from "./dashboard.dto.js";

@Public()
@ApiTags("Dashboard")
@ApiProtected()
@Controller('dashboard')
export class DashboardController {
    constructor(private readonly dashboardService: DashboardService) {}

    @Get()
    @ApiDoc({
        summary: "Buscar resumo mensal do dashboard",
        description: "Filtra os dados por mês e ano. Se omitidos, utiliza o mês atual. O estoque baixo reflete o estoque atual.",
    })
    async getDashboard(@ZodQuery(DashboardQuerySchema) query: DashboardQueryDto) {
        const dashboard = await this.dashboardService.getDashboard(query)

        return {
            message: "Resumo do dashboard encontrado com sucesso",
            dashboard,
        }
    }
}