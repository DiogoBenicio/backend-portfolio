package com.portfolio.weatherapi.adapter.out.postgres;

import com.portfolio.weatherapi.domain.model.Weather;
import com.portfolio.weatherapi.domain.port.out.HistoricalWeatherClient;
import com.portfolio.weatherapi.domain.port.out.WeatherProviderClient;
import com.portfolio.weatherapi.support.AbstractPostgresIT;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Cenários "Banco vazio", "Banco existente sem o índice", "Subida repetida" e "Plano de execução usa o índice"
 * (weather-history). Sobe a aplicação inteira contra PostgreSQL 15 real (Testcontainers).
 */
@SpringBootTest(properties = {
        "openweather.api-key=test-key",
        "spring.jpa.properties.hibernate.session_factory.statement_inspector=com.portfolio.weatherapi.adapter.out.postgres.SqlCapture"})
@ExtendWith(OutputCaptureExtension.class)
@DisplayName("weather_data — índice funcional lower(city), timestamp")
class WeatherCityIndexIT extends AbstractPostgresIT {

    private static final String INDEX = "idx_weather_city_lower_timestamp";
    private static final Instant BASE = Instant.parse("2025-03-01T00:00:00Z");
    private static final int RECIFE_HOURS = 510;
    private static final Instant FROM = BASE;
    private static final Instant TO = BASE.plusSeconds(3600L * RECIFE_HOURS);

    @Autowired private JdbcTemplate jdbc;
    @Autowired private DataSource dataSource;
    @Autowired private WeatherJpaRepository repository;
    @Autowired private PostgresWeatherAdapter adapter;
    @Autowired private CityIndexInitializer initializer;
    @MockitoBean private WeatherProviderClient providerClient;
    @MockitoBean private HistoricalWeatherClient historicalClient;

    @BeforeEach
    void seed() {
        repository.deleteAll();
        for (int i = 0; i < RECIFE_HOURS; i++) {
            adapter.save(weather("Recife", BASE.plusSeconds(3600L * i)));
        }
        for (int i = 0; i < 5; i++) {
            adapter.save(weather("São Paulo", BASE.plusSeconds(3600L * i)));
        }
        SqlCapture.clear();
    }

    private static Weather weather(String city, Instant ts) {
        return new Weather(city, "BR", -8.0, -34.9, 28.0, 30.0, 60, 1012, 5.0, "NE",
                "ensolarado", "01d", 5, 0.0, 20.0, 100.0, ts);
    }

    private int indexCount() {
        Integer n = jdbc.queryForObject(
                "SELECT count(*) FROM pg_indexes WHERE tablename = 'weather_data' AND indexname = ?",
                Integer.class, INDEX);
        return n == null ? 0 : n;
    }

    @Test
    @DisplayName("índice existe em pg_indexes após o boot, com lower(city), e o boot não loga erro de DDL")
    void indexExistsAfterBoot(CapturedOutput output) {
        assertThat(indexCount()).isEqualTo(1);
        String def = jdbc.queryForObject(
                "SELECT indexdef FROM pg_indexes WHERE indexname = ?", String.class, INDEX);
        assertThat(def).containsIgnoringCase("lower(").contains("timestamp");
        assertThat(output.getAll()).doesNotContain("Error executing DDL");
    }

    @Test
    @DisplayName("reexecutar o inicializador é idempotente; recriar após drop preserva as leituras")
    void initializerIsIdempotent() {
        long rows = repository.count();

        initializer.ensureIndex();
        assertThat(indexCount()).isEqualTo(1);

        jdbc.execute("DROP INDEX IF EXISTS " + INDEX);
        assertThat(indexCount()).isZero();

        initializer.ensureIndex();
        initializer.ensureIndex();
        assertThat(indexCount()).isEqualTo(1);
        assertThat(repository.count()).isEqualTo(rows);
    }

    @Test
    @DisplayName("histórico: página menor que o total, ordem decrescente e count com lower(")
    void historyPaginatesInDescendingOrderAndRunsCount() {
        Page<Weather> page = adapter.findByCity("RECIFE", FROM, TO,
                PageRequest.of(0, 2, Sort.by(Sort.Direction.DESC, "timestamp")));

        assertThat(page.getTotalElements()).isEqualTo(RECIFE_HOURS);
        assertThat(page.getContent()).extracting(Weather::timestamp)
                .containsExactly(BASE.plusSeconds(3600L * (RECIFE_HOURS - 1)),
                        BASE.plusSeconds(3600L * (RECIFE_HOURS - 2)));

        List<String> count = cityQueries().stream().filter(s -> s.contains("count(")).toList();
        assertThat(count).as("count query executada").isNotEmpty();
        assertThat(count).allSatisfy(s -> assertThat(s).contains("lower(").doesNotContain("upper("));
    }

    @Test
    @DisplayName("sensores: limite de 500 e ordem crescente, começando pela leitura mais antiga")
    void sensorsAreLimitedTo500InAscendingOrder() {
        List<Weather> r = adapter.findSensorData("recife", FROM, TO);

        assertThat(r).hasSize(500);
        assertThat(r).extracting(Weather::timestamp).isSorted();
        assertThat(r.get(0).timestamp()).isEqualTo(BASE);
        assertThat(r.get(499).timestamp()).isEqualTo(BASE.plusSeconds(3600L * 499));
    }

    @Test
    @DisplayName("EXPLAIN do SQL real do Hibernate e da consulta nativa usa o índice, com seqscan desabilitado")
    void plansOfRealQueriesUseIndex() throws Exception {
        adapter.findByCity("RECIFE", FROM, TO,
                PageRequest.of(0, 2, Sort.by(Sort.Direction.DESC, "timestamp")));
        adapter.findSensorData("RECIFE", FROM, TO);
        List<String> queries = cityQueries();
        String history = queries.stream().filter(s -> s.contains(" desc")).findFirst().orElseThrow();
        assertThat(queries).as("SQL capturado").hasSize(3);
        String count = queries.stream().filter(s -> s.contains("count(")).findFirst().orElseThrow();
        String sensors = queries.stream().filter(s -> !s.contains("count(") && !s.contains(" desc")).findFirst().orElseThrow();

        String from = "'" + FROM + "'::timestamptz";
        String to = "'" + TO + "'::timestamptz";
        String calendar = """
                SELECT DISTINCT TO_CHAR(timestamp AT TIME ZONE 'UTC', 'YYYY-MM-DD')
                FROM weather_data
                WHERE LOWER(city) = LOWER('SÃO PAULO')
                  AND timestamp >= %s AND timestamp < %s
                ORDER BY 1""".formatted(from, to);

        try (Connection c = dataSource.getConnection(); Statement st = c.createStatement()) {
            st.execute("SET enable_seqscan = off");
            try {
                assertUsesIndexOnLowerCity(explain(st, bind(history, "'RECIFE'", from, to, "2")), history);
                assertUsesIndexOnLowerCity(explain(st, bind(count, "'RECIFE'", from, to)), count);
                assertUsesIndexOnLowerCity(explain(st, bind(sensors, "'RECIFE'", from, to, "500")), sensors);
                assertUsesIndexOnLowerCity(explain(st, calendar), calendar);
            } finally {
                st.execute("RESET enable_seqscan");
            }
        }
    }

    /**
     * O btree pode varrer o índice inteiro usando só a coluna timestamp, então citar o índice não basta:
     * a condição de índice precisa conter lower(city).
     */
    private static void assertUsesIndexOnLowerCity(String plan, String sql) {
        assertThat(plan).as(sql).contains(INDEX);
        assertThat(plan).as("Index Cond de " + sql).containsPattern("Index Cond: .*lower\\(");
    }

    /** SQL do Hibernate que toca weather_data, em minúsculas. */
    private static List<String> cityQueries() {
        return SqlCapture.SQL.stream()
                .filter(s -> s.contains("weather_data")).map(String::toLowerCase).toList();
    }

    /** Substitui cada {@code ?} pelo literal tipado correspondente, na ordem. */
    private static String bind(String sql, String... literals) {
        StringBuilder out = new StringBuilder();
        int idx = 0;
        for (char ch : sql.toCharArray()) {
            if (ch == '?') {
                assertThat(idx).as("parâmetros em: " + sql).isLessThan(literals.length);
                out.append(literals[idx++]);
            } else {
                out.append(ch);
            }
        }
        assertThat(idx).as("quantidade de ? em: " + sql).isEqualTo(literals.length);
        return out.toString();
    }

    private static String explain(Statement st, String sql) throws Exception {
        StringBuilder plan = new StringBuilder();
        try (ResultSet rs = st.executeQuery("EXPLAIN " + sql)) {
            while (rs.next()) plan.append(rs.getString(1)).append('\n');
        }
        return plan.toString();
    }
}
