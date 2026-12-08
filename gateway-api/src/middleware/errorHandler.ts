import { FastifyError, FastifyReply, FastifyRequest } from "fastify";
import { logger } from "../utils/logger";

interface GatewayError {
  statusCode?: number;
  status?: number; // @fastify/rate-limit lança o objeto do errorResponseBuilder
  code?: string;
  validation?: unknown;
  message?: string;
  name?: string;
  stack?: string;
  retryAfter?: string;
  retryAfterMs?: number;
}

export function errorHandler(
  error: FastifyError | GatewayError,
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const err = error as GatewayError;
  const status = err.statusCode ?? err.status ?? 500;

  // Corpo inválido em /api/auth/*: a mensagem do parser cita trecho do corpo
  // (pode conter senha); não vai para a resposta nem para o log.
  const path = request.url.split("?")[0];
  const isBodyParseError =
    err.name === "SyntaxError" ||
    (err.code?.startsWith("FST_ERR_CTP") && status < 500);
  if (path.startsWith("/api/auth/") && isBodyParseError && status !== 413) {
    logger.warn(`Corpo inválido em rota de auth  [${request.method} ${path}]`);
    return reply.status(400).send({
      status: 400,
      error: "Bad Request",
      message: "Corpo da requisição inválido",
    });
  }

  // Erros de validação do Fastify
  if (err.code === "FST_ERR_VALIDATION" || err.validation) {
    logger.warn(
      `Validação falhou: ${err.message ?? "erro desconhecido"}  [${request.method} ${request.url}]`,
    );
    return reply.status(422).send({
      status: 422,
      error: "Unprocessable Entity",
      message: err.message ?? "Erro de validação",
    });
  }

  // Rate limit: preserva o contrato { status, error, message, retryAfter, retryAfterMs }
  if (status === 429) {
    return reply.status(429).send({
      status: 429,
      error: "Too Many Requests",
      message:
        err.message ?? "Muitas requisições. Aguarde antes de tentar novamente.",
      retryAfter: err.retryAfter,
      retryAfterMs: err.retryAfterMs,
    });
  }

  if (status >= 500) {
    logger.error(`Erro interno: ${err.message ?? "erro desconhecido"}`, {
      method: request.method,
      url: request.url,
      ip: request.ip,
      stack: err.stack,
    });
  } else {
    logger.warn(
      `Erro ${status}: ${err.message ?? "erro desconhecido"}  [${request.method} ${request.url}]`,
    );
  }

  return reply.status(status).send({
    status,
    error: err.name ?? "Error",
    message:
      status >= 500
        ? "Erro interno do servidor"
        : (err.message ?? "Erro interno"),
  });
}
