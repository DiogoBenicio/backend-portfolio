package com.portfolio.weatherapi.config;

import com.portfolio.weatherapi.adapter.out.openmeteo.OpenMeteoClientAdapter;
import com.portfolio.weatherapi.adapter.out.openweather.OpenWeatherClientAdapter;
import com.portfolio.weatherapi.adapter.out.openweather.OpenWeatherProperties;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.reactive.function.client.WebClient;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Regressão: os adapters de provedor têm um construtor extra (package-private, para testes).
 * Sem marcar o construtor de injeção, o Spring procura um construtor padrão e o boot falha
 * com "No default constructor found". Testes que instanciam o adapter com {@code new}
 * não pegam isso — por isso aqui os adapters são criados pelo contêiner.
 */
@DisplayName("Adapters de provedor — instanciáveis pelo contêiner Spring")
class ProviderAdaptersContextTest {

    @Configuration
    @EnableConfigurationProperties(OpenWeatherProperties.class)
    static class Cfg {}

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withUserConfiguration(Cfg.class)
            .withBean(WebClient.Builder.class, WebClient::builder)
            .withPropertyValues("openweather.api-key=abc123");

    @Test
    @DisplayName("OpenWeatherClientAdapter sobe no contexto")
    void openWeatherAdapterIsCreatedByContainer() {
        runner.withBean(OpenWeatherClientAdapter.class).run(ctx -> {
            assertThat(ctx).hasNotFailed();
            assertThat(ctx).hasSingleBean(OpenWeatherClientAdapter.class);
        });
    }

    @Test
    @DisplayName("OpenMeteoClientAdapter sobe no contexto")
    void openMeteoAdapterIsCreatedByContainer() {
        runner.withBean(OpenMeteoClientAdapter.class).run(ctx -> {
            assertThat(ctx).hasNotFailed();
            assertThat(ctx).hasSingleBean(OpenMeteoClientAdapter.class);
        });
    }
}
