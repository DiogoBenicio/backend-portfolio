package com.portfolio.weatherapi.adapter.out.openweather;

import com.portfolio.weatherapi.adapter.in.web.GlobalExceptionHandler;
import com.portfolio.weatherapi.application.dto.ErrorResponse;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientRequestException;
import reactor.core.publisher.Mono;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("OpenWeatherClientAdapter — timeout e resposta vazia")
class OpenWeatherClientAdapterTimeoutTest {

    private static OpenWeatherClientAdapter adapter(WebClient.Builder builder) {
        OpenWeatherProperties props = new OpenWeatherProperties();
        props.setApiKey("k");
        props.setBaseUrl("http://127.0.0.1:1/data/2.5");
        return new OpenWeatherClientAdapter(builder, props, Duration.ofMillis(200));
    }

    @Test
    @DisplayName("provedor que aceita a conexão mas não responde é abortado e vira 504")
    void shouldAbortSlowProviderAndMapTo504() {
        WebClient.Builder neverResponds = WebClient.builder().exchangeFunction(req -> Mono.never());
        OpenWeatherClientAdapter adapter = adapter(neverResponds);

        long start = System.nanoTime();
        assertThatThrownBy(() -> adapter.fetchCurrentWeather("Recife", "BR"))
                .isInstanceOf(WebClientRequestException.class)
                .satisfies(ex -> {
                    ResponseEntity<ErrorResponse> resp = new GlobalExceptionHandler()
                            .handleWebClientRequestError((WebClientRequestException) ex,
                                    new MockHttpServletRequest("GET", "/x"));
                    assertThat(resp.getStatusCode().value()).isEqualTo(504);
                });
        assertThat(Duration.ofNanos(System.nanoTime() - start)).isLessThan(Duration.ofSeconds(3));
    }
}
