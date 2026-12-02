import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import type { Env } from './config/env.js';

async function bootstrap() {
  const { AppModule } = await import('./app.module.js');
  const { setupSwagger } = await import('./modules/swagger/setup-swagger.js');
  const app = await NestFactory.create(AppModule);

  app.enableShutdownHooks();//enableShutdownHooks é um método que permite que a aplicação seja encerrada de forma correta em casos de shut down do servidor.

  const config = app.get(ConfigService<Env, true>);

  app.enableCors({
    origin: config.get('WEB_ORIGIN', { infer: true }),
    credentials: true,
  })
  
  app.setGlobalPrefix('api')
  app.use(cookieParser());
  setupSwagger(app);
  const port = process.env.PORT ?? 3000
  await app.listen(port);
  console.log("Server is running on port ", port)
}

try {
  await bootstrap();
} catch (error) {
  const message =
    error instanceof Error ? `${error.name}: ${error.message}` : 'Unknown startup error';
  const sanitizedMessage = message.replace(
    /(postgres(?:ql)?:\/\/[^:@\s/]+:)[^@\s/]+@/gi,
    '$1[redacted]@',
  );
  console.error(`[bootstrap] ${sanitizedMessage}`);
  throw error;
}
