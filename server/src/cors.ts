import type { INestApplication } from '@nestjs/common';

/**
 * In development the web app runs on another port, so the browser needs
 * permission to call the API. When deployed they share one address, and no
 * other website should be allowed.
 */
export function allowDevelopmentOrigins(
  app: INestApplication,
  environment = process.env.NODE_ENV,
): void {
  if (environment !== 'production') app.enableCors();
}
