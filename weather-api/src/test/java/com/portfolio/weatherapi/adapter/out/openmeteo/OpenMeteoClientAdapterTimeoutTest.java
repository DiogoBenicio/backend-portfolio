package com.portfolio.weatherapi.adapter.out.openmeteo;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientRequestException;
import reactor.core.publisher.Mono;

import java.time.Duration;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("OpenMeteoClientAdapter — timeout")
class OpenMeteoClientAdapterTimeoutTest {

    @Test
    @DisplayName("Open-Meteo lento é abortado com WebClientRequestException (mapeada para 504)")
    void shouldAbortSlowProvider() {
        WebClient.Builder neverResponds = WebClient.builder().exchangeFunction(req -> Mono.never());
        OpenMeteoClientAdapter adapter = new OpenMeteoClientAdapter(neverResponds, Duration.ofMillis(200));

        assertThatThrownBy(() -> adapter.fetchHistoricalHourly("Recife", -8.0, -34.9,
                Instant.parse("2025-03-01T00:00:00Z"), Instant.parse("2025-03-02T00:00:00Z")))
                .isInstanceOf(WebClientRequestException.class);
    }
}
