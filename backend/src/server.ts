import 'dotenv/config';
import cors from '@fastify/cors';
import Fastify from 'fastify';
import { runMigrations } from './db.js';
import { registerRoutes } from './routes.js';

const app = Fastify({ logger: true });

await app.register(cors, {
  origin: ['http://localhost:3000'],
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
});

app.setErrorHandler((error, _req, reply) => {
  app.log.error(error);
  reply.code(500).send({
    status: 'error',
    message: 'Internal Server Error',
    display: true,
  });
});

await runMigrations();
await registerRoutes(app);

const port = Number(process.env.PORT ?? 3001);
await app.listen({ port, host: '0.0.0.0' });