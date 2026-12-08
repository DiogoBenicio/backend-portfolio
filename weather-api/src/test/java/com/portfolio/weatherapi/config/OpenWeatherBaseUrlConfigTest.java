package com.portfolio.weatherapi.config;

import com.portfolio.weatherapi.adapter.out.openweather.OpenWeatherProperties;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Configuration;

import static org.assertj.core.api.Assertions.assertThat;

/** Carrega o application.yml real para provar o placeholder OPENWEATHER_BASE_URL. */
@DisplayName("OPENWEATHER_BASE_URL — URL base do provedor configurável por ambiente")
class OpenWeatherBaseUrlConfigTest {

    private static final String DEFAULT_URL = "https://api.openweathermap.org/data/2.5";
    private static final String STUB_URL = "http://wiremock:8080/data/2.5";

    @Configuration
    @EnableConfigurationProperties(OpenWeatherProperties.class)
    static class Cfg {}

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withUserConfiguration(Cfg.class)
            .withInitializer(new ConfigDataApplicationContextInitializer());

    @Test
    @DisplayName("sem a variável usa a URL padrão da OpenWeather")
    void shouldUseDefaultWhenVariableAbsent() {
        runner.withPropertyValues("OPENWEATHER_API_KEY=abc123").run(ctx -> {
            assertThat(ctx).hasNotFailed();
            String base = ctx.getBean(OpenWeatherProperties.class).getBaseUrl();
            assertThat(base).isEqualTo(DEFAULT_URL);
        });
    }

    @Test
    @DisplayName("com a variável usa a URL do stub e mantém a chave fictícia")
    void shouldUseCustomUrlFromVariable() {
        runner.withPropertyValues("OPENWEATHER_API_KEY=ci-fake-key", "OPENWEATHER_BASE_URL=" + STUB_URL)
                .run(ctx -> {
                    assertThat(ctx).hasNotFailed();
                    OpenWeatherProperties props = ctx.getBean(OpenWeatherProperties.class);
                    assertThat(props.getApiKey()).isEqualTo("ci-fake-key");
                    assertThat(props.getBaseUrl()).isEqualTo(STUB_URL);
                });
    }

    @Test
    @DisplayName("chave vazia com URL customizada ainda falha o startup com a mensagem de chave obrigatória")
    void shouldFailWithBlankKeyEvenWithCustomUrl() {
        runner.withPropertyValues("OPENWEATHER_API_KEY=", "OPENWEATHER_BASE_URL=" + STUB_URL).run(ctx -> {
            assertThat(ctx).hasFailed();
            StringBuilder messages = new StringBuilder();
            for (Throwable t = ctx.getStartupFailure(); t != null; t = t.getCause()) {
                messages.append(t.getMessage()).append(" | ");
            }
            assertThat(messages.toString()).contains("OPENWEATHER_API_KEY é obrigatória");
        });
    }
}
