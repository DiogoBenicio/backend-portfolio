package com.portfolio.weatherapi.support;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@DisplayName("Container PostgreSQL de integração")
class PostgresContainerSmokeIT extends AbstractPostgresIT {

    @Autowired private JdbcTemplate jdbc;

    @Test
    @DisplayName("é um PostgreSQL 15 e responde select 1")
    void shouldRunPostgres15() {
        assertThat(jdbc.queryForObject("select 1", Integer.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("show server_version", String.class)).startsWith("15.");
    }
}
