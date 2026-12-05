package com.portfolio.weatherapi.adapter.out.postgres;

import com.portfolio.weatherapi.domain.model.Weather;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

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
        "spring.jpa.hibernate.ddl-auto=create-drop",
        // H2 com o PostgreSQLDialect herdado do application.yml desloca Instant pelo fuso da JVM
        "spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.H2Dialect"
})
@Import(PostgresWeatherAdapter.class)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
@DisplayName("PostgresWeatherAdapter — save idempotente")
class PostgresWeatherAdapterIdempotencyTest {

    @Autowired private PostgresWeatherAdapter adapter;
    @Autowired private WeatherJpaRepository jpaRepository;

    @org.junit.jupiter.api.BeforeEach
    void cleanTable() {
        jpaRepository.deleteAll();
    }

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

    @Autowired private PlatformTransactionManager txManager;

    @Test
    @SuppressWarnings("null")
    @DisplayName("race determinístico: B grava o mesmo slot enquanto A segura o commit; ninguém falha e o valor de A fica")
    void shouldSerializeTwoTransactionsOnSameSlot() throws Exception {
        Instant ts = Instant.parse("2025-06-01T09:00:00Z");
        TransactionTemplate tx = new TransactionTemplate(txManager);
        CountDownLatch aWrote = new CountDownLatch(1);
        CountDownLatch aMayCommit = new CountDownLatch(1);
        CountDownLatch bStarted = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<?> a = pool.submit(() -> tx.executeWithoutResult(s -> {
                adapter.save(weather("Belem", ts, 11.0));
                aWrote.countDown();
                try {
                    if (!aMayCommit.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("latch");
                } catch (InterruptedException e) {
                    throw new IllegalStateException(e);
                }
            }));
            assertThat(aWrote.await(10, TimeUnit.SECONDS)).isTrue();

            Future<?> b = pool.submit(() -> {
                bStarted.countDown();
                tx.executeWithoutResult(s -> adapter.save(weather("Belem", ts, 22.0)));
            });
            assertThat(bStarted.await(10, TimeUnit.SECONDS)).isTrue();
            Thread.sleep(500); // B precisa estar bloqueada na PK de A
            assertThat(b.isDone()).as("B deve estar bloqueada até A comitar").isFalse();

            aMayCommit.countDown();
            assertThatCode(() -> a.get(10, TimeUnit.SECONDS)).doesNotThrowAnyException();
            assertThatCode(() -> b.get(10, TimeUnit.SECONDS)).doesNotThrowAnyException();
        } finally {
            aMayCommit.countDown();
            pool.shutdownNow();
        }

        List<WeatherEntity> rows = jpaRepository.findAll().stream()
                .filter(e -> e.getCity().equals("Belem")).toList();
        assertThat(rows).hasSize(1);
        assertThat(rows.get(0).getTemperature()).isEqualTo(11.0);
    }

    @Test
    @SuppressWarnings("null")
    @DisplayName("duas gravações do mesmo slot numa transação externa comitam sem UnexpectedRollbackException")
    void shouldNotMarkOuterTransactionRollbackOnly() {
        Instant ts = Instant.parse("2025-07-01T12:00:00Z");
        TransactionTemplate tx = new TransactionTemplate(txManager);

        assertThatCode(() -> tx.executeWithoutResult(s -> {
            adapter.save(weather("Fortaleza", ts, 31.0));
            adapter.save(weather("Fortaleza", ts, 32.0));
        })).doesNotThrowAnyException();

        List<WeatherEntity> rows = jpaRepository.findAll().stream()
                .filter(e -> e.getCity().equals("Fortaleza")).toList();
        assertThat(rows).hasSize(1);
        assertThat(rows.get(0).getTemperature()).isEqualTo(31.0);
    }

    @Test
    @DisplayName("campos nulos (description, icon, windDirection) são gravados e lidos de volta com o Instant preservado")
    void shouldPersistNullableFields() {
        Instant ts = Instant.parse("2025-08-01T15:00:00Z");
        Weather w = new Weather("Natal", "BR", -5.8, -35.2,
                27.0, 28.0, 70, 1010, 4.0, null,
                null, null, 3, 0.0, 20.0, 100.0, ts);

        assertThatCode(() -> adapter.save(w)).doesNotThrowAnyException();

        List<Weather> read = adapter.findSensorData("Natal", ts.minusSeconds(1), ts.plusSeconds(1));
        assertThat(read).hasSize(1);
        assertThat(read.get(0).description()).isNull();
        assertThat(read.get(0).icon()).isNull();
        assertThat(read.get(0).windDirection()).isNull();
        assertThat(read.get(0).timestamp()).isEqualTo(ts);
    }
}
