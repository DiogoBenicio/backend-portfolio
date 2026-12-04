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
