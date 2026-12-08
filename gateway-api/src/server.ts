import { env } from "./config/env";
import {
  PROBLEM_MESSAGES,
  defaultAuthConfigProblems,
} from "./config/authStartup";
import { buildServer } from "./app";
import { logger, printBanner } from "./utils/logger";

async function main() {
  // Handlers globais de erros não capturados
  process.on("unhandledRejection", (reason) => {
    logger.error("Unhandled Promise Rejection:", reason);
    process.exit(1);
  });
  process.on("uncaughtException", (err) => {
    logger.error("Uncaught Exception:", err);
    process.exit(1);
  });

  printBanner();

  const problems = defaultAuthConfigProblems();
  if (problems.length > 0) {
    logger.warn(
      `Auth admin não configurada; login e rotas protegidas responderão 503: ${problems
        .map((p) => PROBLEM_MESSAGES[p])
        .join("; ")}`,
    );
  }

  const server = await buildServer();

  try {
    await server.listen({ port: env.port, host: "0.0.0.0" });
    logger.info(`Gateway-API rodando em http://0.0.0.0:${env.port}`);
    logger.info(`Upstream Weather → ${process.env.WEATHER_API_URL}`);
    logger.info(`Upstream NPS    → ${process.env.NPS_API_URL}`);
  } catch (err) {
    const unknownErr = err as Error | string | null | undefined;
    logger.error(
      "Falha ao iniciar servidor",
      unknownErr instanceof Error ? unknownErr : new Error(String(unknownErr)),
    );
    process.exit(1);
  }

  const shutdown = async () => {
    logger.info("Encerrando Gateway-API...");
    await server.close();
    process.exit(0);
  };

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

main();
