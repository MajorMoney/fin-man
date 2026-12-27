import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { allowDevelopmentOrigins } from './cors';

describe('Requests from other addresses', () => {
  const allowedOrigin = async (environment: string) => {
    const app = (
      await Test.createTestingModule({}).compile()
    ).createNestApplication({ logger: false });
    allowDevelopmentOrigins(app, environment);
    await app.init();
    const response = await request(app.getHttpServer() as Server)
      .get('/')
      .set('Origin', 'http://localhost:4200');
    await app.close();
    return response.headers['access-control-allow-origin'];
  };

  it('are allowed in development, where the web app has its own port', async () => {
    expect(await allowedOrigin('development')).toBe('*');
  });

  it('are not allowed when deployed', async () => {
    expect(await allowedOrigin('production')).toBeUndefined();
  });
});
