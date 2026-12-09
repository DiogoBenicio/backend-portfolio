package com.portfolio.weatherapi.config;

import com.portfolio.weatherapi.adapter.out.openmeteo.OpenMeteoClientAdapter;
import com.portfolio.weatherapi.adapter.out.openweather.OpenWeatherClientAdapter;
import com.portfolio.weatherapi.adapter.out.openweather.OpenWeatherProperties;
import com.portfolio.weatherapi.domain.model.CityWindData;
import com.portfolio.weatherapi.domain.model.Weather;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.http.codec.autoconfigure.CodecsAutoConfiguration;
import org.springframework.boot.jackson.autoconfigure.JacksonAutoConfiguration;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.boot.webclient.WebClientCustomizer;
import org.springframework.boot.webclient.autoconfigure.WebClientAutoConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.http.client.reactive.MockClientHttpResponse;
import reactor.core.publisher.Mono;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Monta os adapters COMO EM PRODUÇÃO: WebClient.Builder autoconfigurado do Boot (codecs com o JsonMapper
 * do Boot + application.yml real) mais o {@link WebClientConfig}. Só o transporte é trocado por uma
 * resposta fixa. Fixa que primitivo ausente na resposta do provedor decodifica (Jackson 3 rejeita por
 * padrão) — um {@code WebClient.builder()} à mão no lugar do autoconfigurado quebra estes testes.
 */
@DisplayName("Codecs dos provedores — primitivo ausente decodifica como em produção")
class ProviderCodecsContextTest {

    /** OpenWeather sem wind.deg (calmaria) e sem dt. */
    private static final String OWM_SEM_DEG_E_DT = "{\"name\":\"Recife\",\"sys\":{\"country\":\"BR\"},"
            + "\"coord\":{\"lat\":-8.0,\"lon\":-34.9},"
            + "\"weather\":[{\"description\":\"céu limpo\",\"icon\":\"01d\"}],"
            + "\"main\":{\"temp\":28.0,\"feels_like\":30.0,\"humidity\":70,\"pressure\":1012},"
            + "\"wind\":{\"speed\":0.0}}";

    /** Open-Meteo sem latitude. */
    private static final String METEO_SEM_LATITUDE = "{\"longitude\":-34.9,\"hourly\":{"
            + "\"time\":[\"2026-01-01T00:00\"],\"temperature_2m\":[25.0],\"relative_humidity_2m\":[80]}}";

    @Configuration
    @EnableConfigurationProperties(OpenWeatherProperties.class)
    static class Cfg {
        /** Troca só o transporte: a decodificação continua nos codecs do builder autoconfigurado. */
        @Bean
        @Order(Ordered.LOWEST_PRECEDENCE)
        WebClientCustomizer fixedTransport() {
            return builder -> builder.clientConnector((method, uri, callback) -> {
                MockClientHttpResponse response = new MockClientHttpResponse(HttpStatus.OK);
                response.getHeaders().setContentType(MediaType.APPLICATION_JSON);
                response.setBody(uri.getHost().contains("open-meteo") ? METEO_SEM_LATITUDE : OWM_SEM_DEG_E_DT);
                return Mono.just(response);
            });
        }
    }

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withInitializer(new ConfigDataApplicationContextInitializer())
            .withConfiguration(AutoConfigurations.of(
                    JacksonAutoConfiguration.class, CodecsAutoConfiguration.class, WebClientAutoConfiguration.class))
            .withUserConfiguration(WebClientConfig.class, Cfg.class)
            .withPropertyValues("openweather.api-key=abc123");

    @Test
    @DisplayName("OpenWeather sem wind.deg e sem dt decodifica (campos viram 0)")
    void openWeatherWithoutPrimitivesDecodes() {
        runner.withBean(OpenWeatherClientAdapter.class).run(ctx -> {
            assertThat(ctx).hasNotFailed();
            OpenWeatherClientAdapter adapter = ctx.getBean(OpenWeatherClientAdapter.class);

            Weather w = adapter.fetchCurrentWeather("Recife", "BR");
            assertThat(w.city()).isEqualTo("Recife");

            List<CityWindData> wind = adapter.fetchWindFieldData(List.of("Recife"));
            assertThat(wind).hasSize(1);
        });
    }

    @Test
    @DisplayName("Open-Meteo sem latitude decodifica")
    void openMeteoWithoutLatitudeDecodes() {
        runner.withBean(OpenMeteoClientAdapter.class).run(ctx -> {
            assertThat(ctx).hasNotFailed();
            List<Weather> result = ctx.getBean(OpenMeteoClientAdapter.class)
                    .fetchHistoricalHourly("Recife", -8.0, -34.9,
                            Instant.parse("2026-01-01T00:00:00Z"), Instant.parse("2026-01-01T23:00:00Z"));
            assertThat(result).hasSize(1);
        });
    }
}
