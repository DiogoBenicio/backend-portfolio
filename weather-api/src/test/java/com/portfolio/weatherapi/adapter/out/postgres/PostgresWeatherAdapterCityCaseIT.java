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
import org.springframework.data.domain.PageRequest;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** Requisito "Cidade casada sem diferença de maiúsculas" (weather-history), contra PostgreSQL 15 real. */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(PostgresWeatherAdapter.class)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
@DisplayName("PostgresWeatherAdapter — cidade sem diferença de maiúsculas")
class PostgresWeatherAdapterCityCaseIT extends AbstractPostgresIT {

    private static final Instant FROM = Instant.parse("2025-03-01T00:00:00Z");
    private static final Instant TO = Instant.parse("2025-04-01T00:00:00Z");

    @Autowired private PostgresWeatherAdapter adapter;
    @Autowired private WeatherJpaRepository jpaRepository;

    @BeforeEach
    void seed() {
        jpaRepository.deleteAll();
        for (int i = 0; i < 3; i++) {
            adapter.save(weather("Recife", FROM.plusSeconds(3600L * i)));
            adapter.save(weather("São Paulo", FROM.plusSeconds(86400L + 3600L * i)));
        }
    }

    private static Weather weather(String city, Instant ts) {
        return new Weather(city, "BR", -8.0, -34.9, 28.0, 30.0, 60, 1012, 5.0, "NE",
                "ensolarado", "01d", 5, 0.0, 20.0, 100.0, ts);
    }

    @Test
    @DisplayName("history?city=RECIFE traz as mesmas leituras de Recife")
    void historyIgnoresCase() {
        var upper = adapter.findByCity("RECIFE", FROM, TO, PageRequest.of(0, 10));
        var exact = adapter.findByCity("Recife", FROM, TO, PageRequest.of(0, 10));

        assertThat(exact.getTotalElements()).isEqualTo(3);
        assertThat(upper.getTotalElements()).isEqualTo(3);
        assertThat(upper.getContent()).isEqualTo(exact.getContent());
    }

    @Test
    @DisplayName("sensores: recife em minúsculas traz as leituras em ordem crescente")
    void sensorsIgnoreCaseAndKeepOrder() {
        List<Weather> r = adapter.findSensorData("recife", FROM, TO);

        assertThat(r).hasSize(3);
        assertThat(r).extracting(Weather::timestamp).isSorted();
    }

    @Test
    @DisplayName("calendar?city=SÃO PAULO traz os mesmos dias de São Paulo")
    void calendarIgnoresCaseOnAccentedLetters() {
        List<String> exact = adapter.findDaysWithData("São Paulo", 2025, 3);
        List<String> upper = adapter.findDaysWithData("SÃO PAULO", 2025, 3);

        assertThat(exact).containsExactly("2025-03-02");
        assertThat(upper).isEqualTo(exact);
    }

    @Test
    @DisplayName("Sao Paulo (sem acento) não casa com São Paulo")
    void accentIsStillDistinguished() {
        assertThat(adapter.findByCity("Sao Paulo", FROM, TO, PageRequest.of(0, 10)).getContent()).isEmpty();
        assertThat(adapter.findSensorData("Sao Paulo", FROM, TO)).isEmpty();
        assertThat(adapter.findDaysWithData("Sao Paulo", 2025, 3)).isEmpty();
    }
}
