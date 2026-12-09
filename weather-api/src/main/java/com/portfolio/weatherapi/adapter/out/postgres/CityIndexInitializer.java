package com.portfolio.weatherapi.adapter.out.postgres;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Garante o índice funcional (lower(city), timestamp) que atende às consultas por cidade sem diferença de
 * maiúsculas. O {@code @Index} do JPA não suporta expressão, e o {@code ddl-auto: update} só cria a tabela.
 * Idempotente; uma falha é logada como ERROR e não derruba o serviço (o índice é otimização, não correção).
 */
@Component
public class CityIndexInitializer {

    private static final Logger log = LoggerFactory.getLogger(CityIndexInitializer.class);

    static final String INDEX_NAME = "idx_weather_city_lower_timestamp";

    private final JdbcTemplate jdbc;

    public CityIndexInitializer(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void ensureIndex() {
        try {
            jdbc.execute("CREATE INDEX IF NOT EXISTS " + INDEX_NAME
                    + " ON weather_data (lower(city), \"timestamp\")");
            log.info("Índice {} garantido em weather_data", INDEX_NAME);
        } catch (RuntimeException e) {
            log.error("Falha ao criar o índice {} em weather_data; consultas por cidade seguem sem ele", INDEX_NAME, e);
        }
    }
}
