package com.portfolio.weatherapi.config;

import io.netty.channel.ChannelOption;
import org.springframework.boot.webclient.WebClientCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.reactive.ReactorClientHttpConnector;
import reactor.netty.http.client.HttpClient;

import java.time.Duration;

/**
 * Timeouts de conexão e resposta dos provedores. É um customizer (e não um {@code WebClient.Builder}
 * próprio) para manter o builder autoconfigurado do Boot, cujos codecs usam o JsonMapper do Boot
 * (e, portanto, as propriedades {@code spring.jackson.*}).
 */
@Configuration
public class WebClientConfig {

    @Bean
    public WebClientCustomizer providerTimeoutsCustomizer() {
        HttpClient httpClient = HttpClient.create()
                .option(ChannelOption.CONNECT_TIMEOUT_MILLIS, 10_000)
                .responseTimeout(Duration.ofSeconds(15));
        return builder -> builder.clientConnector(new ReactorClientHttpConnector(httpClient));
    }
}
