package com.portfolio.weatherapi.adapter.out.postgres;

import com.portfolio.weatherapi.domain.model.Weather;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

/**
 * Cenário "Gap-fill reexecutado sobre slots já existentes" (weather-history).
 * Usa JPA real (H2 em modo PostgreSQL) sem transação de teste, como em produção:
 * a violação de PK dentro de @Transactional marcava rollback-only e estourava no commit.
 */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:idempotency;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop"
})
@Import(PostgresWeatherAdapter.class)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
@DisplayName("PostgresWeatherAdapter — save idempotente")
class PostgresWeatherAdapterIdempotencyTest {

    @Autowired private PostgresWeatherAdapter adapter;
    @Autowired private WeatherJpaRepository jpaRepository;

    private static Weather weather(String city, Instant ts, double temp) {
        return new Weather(city, "BR", -18.9, -48.3,
                temp, 30.1, 60, 1012, 15.0, "NE",
                "ensolarado", "01d", 5, 0.0, 0.0, 0.0, ts);
    }

    @Test
    @DisplayName("reexecutar save sobre o mesmo slot não lança erro nem duplica")
    void shouldNotFailNorDuplicateWhenSavingSameSlotTwice() {
        Instant ts = Instant.parse("2025-03-15T14:00:00Z");

        adapter.save(weather("Uberlândia", ts, 20.0));

        assertThatCode(() -> adapter.save(weather("Uberlândia", ts.plusSeconds(1200), 99.0)))
                .doesNotThrowAnyException();

        assertThat(jpaRepository.count()).isEqualTo(1);
        // primeiro valor gravado é preservado (DO NOTHING)
        assertThat(jpaRepository.findAll().get(0).getTemperature()).isEqualTo(20.0);
    }

    @Test
    @DisplayName("reexecutar o gap-fill sobre vários slots já persistidos continua idempotente")
    void shouldBeIdempotentAcrossManySlots() {
        Instant base = Instant.parse("2025-04-01T00:00:00Z");
        for (int i = 0; i < 24; i++) {
            adapter.save(weather("Recife", base.plusSeconds(3600L * i), 25.0));
        }
        long before = jpaRepository.count();

        assertThatCode(() -> {
            for (int i = 0; i < 24; i++) {
                adapter.save(weather("Recife", base.plusSeconds(3600L * i), 25.0));
            }
        }).doesNotThrowAnyException();

        assertThat(jpaRepository.count()).isEqualTo(before);
    }

    @Test
    @DisplayName("saves concorrentes sobre o mesmo slot (race) não falham nem duplicam")
    void shouldSurviveConcurrentSavesOfSameSlot() throws Exception {
        Instant ts = Instant.parse("2025-05-01T10:00:00Z");
        int threads = 8;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<?>> futures = new ArrayList<>();
        for (int i = 0; i < threads; i++) {
            futures.add(pool.submit(() -> {
                start.await();
                adapter.save(weather("Manaus", ts, 30.0));
                return null;
            }));
        }
        start.countDown();
        for (Future<?> f : futures) f.get(10, TimeUnit.SECONDS);
        pool.shutdownNow();

        assertThat(jpaRepository.findAll().stream().filter(e -> e.getCity().equals("Manaus"))).hasSize(1);
    }
}
