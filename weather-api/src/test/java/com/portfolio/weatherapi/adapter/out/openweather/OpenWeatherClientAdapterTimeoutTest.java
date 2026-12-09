package com.portfolio.weatherapi.adapter.out.openweather;

import com.portfolio.weatherapi.adapter.in.web.GlobalExceptionHandler;
import com.portfolio.weatherapi.application.dto.ErrorResponse;
import com.portfolio.weatherapi.domain.exception.ProviderResponseException;
import com.portfolio.weatherapi.domain.model.CityWindData;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.reactive.function.client.ClientResponse;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientRequestException;
import reactor.core.publisher.Mono;

import java.time.Duration;
import java.util.List;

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

    @SuppressWarnings("null")
    private static ClientResponse json(String body) {
        return ClientResponse.create(HttpStatus.OK)
                .header("Content-Type", "application/json")
                .body(body)
                .build();
    }

    @Test
    @DisplayName("campo de vento: a cidade que não responde é descartada e as demais voltam (parcial)")
    void shouldDropSlowCityInWindField() {
        String ok = "{\"name\":\"Rapida\",\"coord\":{\"lat\":1.0,\"lon\":2.0},"
                + "\"wind\":{\"speed\":5.0,\"deg\":90},\"dt\":1700000000}";
        WebClient.Builder builder = WebClient.builder().exchangeFunction(req ->
                req.url().getQuery().contains("q=Lenta") ? Mono.never() : Mono.just(json(ok)));
        OpenWeatherClientAdapter adapter = adapter(builder);

        long start = System.nanoTime();
        List<CityWindData> result = adapter.fetchWindFieldData(List.of("Rapida", "Lenta", "Rapida2"));

        assertThat(result).hasSize(2);
        assertThat(result).allMatch(c -> c.name().equals("Rapida"));
        assertThat(Duration.ofNanos(System.nanoTime() - start)).isLessThan(Duration.ofSeconds(3));
    }

    @Test
    @DisplayName("campo de vento: todas as cidades lentas devolvem lista vazia sem travar")
    void shouldReturnEmptyWhenAllCitiesHang() {
        WebClient.Builder builder = WebClient.builder().exchangeFunction(req -> Mono.never());
        OpenWeatherClientAdapter adapter = adapter(builder);

        long start = System.nanoTime();
        assertThat(adapter.fetchWindFieldData(List.of("A", "B", "C", "D"))).isEmpty();
        assertThat(Duration.ofNanos(System.nanoTime() - start)).isLessThan(Duration.ofSeconds(3));
    }

    @Test
    @DisplayName("resposta vazia do provedor lança ProviderResponseException (502), não IllegalStateException")
    void shouldThrowProviderResponseExceptionOnEmptyBody() {
        WebClient.Builder empty = WebClient.builder().exchangeFunction(req ->
                Mono.just(ClientResponse.create(HttpStatus.OK).build()));
        OpenWeatherClientAdapter adapter = adapter(empty);

        assertThatThrownBy(() -> adapter.fetchCurrentWeather("Recife", "BR"))
                .isInstanceOf(ProviderResponseException.class);
        assertThatThrownBy(() -> adapter.fetchCurrentWeatherByCoords(1.0, 2.0))
                .isInstanceOf(ProviderResponseException.class);
        assertThatThrownBy(() -> adapter.fetchForecast("Recife", 2))
                .isInstanceOf(ProviderResponseException.class);
    }
}
