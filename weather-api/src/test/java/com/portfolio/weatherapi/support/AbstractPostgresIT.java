package com.portfolio.weatherapi.support;

import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.testcontainers.containers.PostgreSQLContainer;

import java.time.Duration;

/**
 * Base dos testes de integração: um único PostgreSQL 15 por JVM (singleton), igual ao de produção.
 * O container é encerrado pelo Ryuk ao fim da JVM; {@code @ServiceConnection} injeta a datasource.
 */
public abstract class AbstractPostgresIT {

    @ServiceConnection
    @SuppressWarnings("resource") // singleton compartilhado entre ITs; o Ryuk encerra o container
    protected static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>("postgres:15-alpine")
                    .withStartupTimeout(Duration.ofSeconds(120));

    static {
        POSTGRES.start();
    }
}
