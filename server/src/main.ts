import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { allowDevelopmentOrigins } from './cors';
import { FinManLogger } from './fin-man-logger';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
  logger: new FinManLogger(),
});
  allowDevelopmentOrigins(app);
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
