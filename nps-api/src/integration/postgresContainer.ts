import { execFileSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";
import {
  PostgreSqlContainer,
  StartedPostgreSqlContainer,
} from "@testcontainers/postgresql";

export interface TestDatabase {
  prisma: PrismaClient;
  stop: () => Promise<void>;
}

/**
 * Sobe um PostgreSQL 15 real, aplica as migrations com `prisma migrate deploy`
 * (o mesmo comando do entrypoint de produção) e devolve um PrismaClient conectado.
 */
export async function startTestDatabase(): Promise<TestDatabase> {
  const container: StartedPostgreSqlContainer = await new PostgreSqlContainer(
    "postgres:15-alpine",
  )
    .withStartupTimeout(120_000)
    .start();
  const url = container.getConnectionUri();

  execFileSync("npx", ["prisma", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
  });

  const prisma = new PrismaClient({ datasources: { db: { url } } });
  await prisma.$connect();

  return {
    prisma,
    stop: async () => {
      await prisma.$disconnect();
      await container.stop();
    },
  };
}
