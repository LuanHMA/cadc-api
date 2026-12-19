import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module.js';
import type { Env } from './config/env.js';
import { setupSwagger } from './modules/swagger/setup-swagger.js';
import { RequestMethod } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.enableShutdownHooks();//enableShutdownHooks é um método que permite que a aplicação seja encerrada de forma correta em casos de shut down do servidor.

  const config = app.get(ConfigService<Env, true>);

  app.enableCors({
    origin: config.get('WEB_ORIGIN', { infer: true }),
    credentials: true,
  })

  app.getHttpAdapter().getInstance().set('trust proxy', 1);

  app.setGlobalPrefix('api', { exclude: [{ path: "/", method: RequestMethod.GET }] })
  app.use(cookieParser());

  setupSwagger(app);
  const port = process.env.PORT ?? 3000
  await app.listen(port);

  console.log("Server is running on port ", port)
}

await bootstrap();
