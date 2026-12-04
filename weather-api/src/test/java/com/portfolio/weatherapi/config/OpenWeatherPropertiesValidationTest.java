package com.portfolio.weatherapi.config;

import com.portfolio.weatherapi.adapter.out.openweather.OpenWeatherProperties;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Configuration;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("OpenWeatherProperties — fail-fast da API key")
class OpenWeatherPropertiesValidationTest {

    @Configuration
    @EnableConfigurationProperties(OpenWeatherProperties.class)
    static class Cfg {}

    private final ApplicationContextRunner runner = new ApplicationContextRunner().withUserConfiguration(Cfg.class);

    @Test
    @DisplayName("chave ausente falha o startup com mensagem clara")
    void shouldFailWhenKeyMissing() {
        runner.run(ctx -> {
            assertThat(ctx).hasFailed();
            assertThat(rootMessages(ctx.getStartupFailure())).contains("OPENWEATHER_API_KEY");
        });
    }

    @Test
    @DisplayName("chave vazia/em branco falha o startup")
    void shouldFailWhenKeyBlank() {
        runner.withPropertyValues("openweather.api-key=   ").run(ctx -> {
            assertThat(ctx).hasFailed();
            assertThat(rootMessages(ctx.getStartupFailure())).contains("OPENWEATHER_API_KEY");
        });
    }

    @Test
    @DisplayName("chave presente conclui o startup")
    void shouldStartWhenKeyPresent() {
        runner.withPropertyValues("openweather.api-key=abc123").run(ctx -> {
            assertThat(ctx).hasNotFailed();
            assertThat(ctx.getBean(OpenWeatherProperties.class).getApiKey()).isEqualTo("abc123");
        });
    }

    private static String rootMessages(Throwable t) {
        StringBuilder sb = new StringBuilder();
        for (; t != null; t = t.getCause()) sb.append(t.getMessage()).append(" | ");
        return sb.toString();
    }
}
