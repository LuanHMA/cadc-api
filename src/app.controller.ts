import { Controller, Get } from "@nestjs/common";
import { Public } from "./modules/auth/decorators/public.decorator.js";

@Public()
@Controller()
export class AppController {
    constructor() { }

    @Get()
    getRoot() {
        return { message: "CADC API is running" }
    }
}
