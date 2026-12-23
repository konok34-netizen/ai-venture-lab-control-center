import { buildApp, createDatabaseReadinessCheck } from "./app.js";

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? "0.0.0.0";
const app = buildApp(createDatabaseReadinessCheck(process.env.DATABASE_URL));

try {
  await app.listen({ port, host });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
