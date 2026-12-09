package com.portfolio.weatherapi.adapter.out.postgres;

import com.portfolio.weatherapi.domain.model.Weather;
import com.portfolio.weatherapi.support.AbstractPostgresIT;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.TimeZone;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Requisito "Instantes persistidos independentes do fuso do processo" (weather-history).
 * Roda na execução failsafe {@code non-utc-timezone}, numa JVM iniciada em America/Sao_Paulo (ver pom.xml).
 */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(PostgresWeatherAdapter.class)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
@DisplayName("PostgresWeatherAdapter — JVM fora de UTC")
class PostgresWeatherAdapterNonUtcTimeZoneIT extends AbstractPostgresIT {

    @Autowired private PostgresWeatherAdapter adapter;
    @Autowired private WeatherJpaRepository jpaRepository;

    @BeforeEach
    void setUp() {
        // Sem isto o teste passaria trivialmente se rodasse na execução padrão (UTC).
        assertThat(TimeZone.getDefault().getRawOffset())
                .as("este teste precisa de uma JVM iniciada fora de UTC")
                .isNotZero();
        jpaRepository.deleteAll();
    }

    private static Weather weather(String city, Instant ts, double temp) {
        return new Weather(city, "BR", -25.4, -49.3,
                temp, temp, 60, 1012, 5.0, "S",
                "nublado", "04d", 2, 0.0, 10.0, 50.0, ts);
    }

    @Test
    @DisplayName("Processo fora de UTC: o instante gravado volta idêntico na consulta")
    void shouldReadBackSameInstant() {
        Instant ts = Instant.parse("2025-08-01T15:00:00Z");

        adapter.save(weather("Curitiba", ts, 18.0));

        List<Weather> read = adapter.findSensorData("Curitiba", ts.minusSeconds(1), ts.plusSeconds(1));
        assertThat(read).hasSize(1);
        assertThat(read.get(0).timestamp()).isEqualTo(ts);
        // o id determinístico deriva do instante em UTC (15:00Z), não do fuso da JVM
        assertThat(jpaRepository.findAll()).extracting(WeatherEntity::getId)
                .containsExactly("curitiba-2025-08-01-15");
    }

    @Test
    @DisplayName("Reexecução: regravar o mesmo slot não cria registro nem desloca o instante")
    void shouldNotDuplicateNorShiftOnRerun() {
        Instant ts = Instant.parse("2025-08-02T09:00:00Z");

        adapter.save(weather("Goiania", ts, 22.0));
        adapter.save(weather("Goiania", ts, 23.0));

        List<WeatherEntity> rows = jpaRepository.findAll();
        assertThat(rows).hasSize(1);
        assertThat(rows.get(0).getTimestamp()).isEqualTo(ts);
    }
}
