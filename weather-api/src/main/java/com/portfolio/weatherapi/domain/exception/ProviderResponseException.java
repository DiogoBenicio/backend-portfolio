package com.portfolio.weatherapi.domain.exception;

/**
 * Resposta vazia ou inválida de um provedor externo de clima. Mapeada para 502.
 * Distinta de IllegalStateException genérica, que indica bug interno (500).
 */
public class ProviderResponseException extends RuntimeException {

    public ProviderResponseException(String message) {
        super(message);
    }
}
