package com.portfolio.weatherapi.adapter.in.web;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.classic.spi.IThrowableProxy;
import ch.qos.logback.core.read.ListAppender;
import com.portfolio.weatherapi.application.dto.ErrorResponse;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.reactive.function.client.WebClientRequestException;
import org.springframework.web.reactive.function.client.WebClientResponseException;

import java.net.ConnectException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** Acceptance (red) tests for the "Segredos fora dos logs" requirement of the error contract. */
class GlobalExceptionHandlerLogRedactionTest {

    private static final String SECRET = "SECRETKEY123";
    private static final String PROVIDER_URL =
            "https://api.openweathermap.org/data/2.5/weather?q=x&appid=" + SECRET;
    private static final String ENDPOINT = "/api/v1/weather/current";

    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();
    private Logger logger;
    private ListAppender<ILoggingEvent> appender;
    private Level previousLevel;

    @BeforeEach
    void attachAppender() {
        logger = (Logger) LoggerFactory.getLogger(GlobalExceptionHandler.class);
        previousLevel = logger.getLevel();
        logger.setLevel(Level.TRACE);
        appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);
    }

    @AfterEach
    void detachAppender() {
        logger.detachAppender(appender);
        logger.setLevel(previousLevel);
        appender.stop();
    }

    private static MockHttpServletRequest request() {
        return new MockHttpServletRequest("GET", ENDPOINT);
    }

    @SuppressWarnings("null")
    private static WebClientResponseException responseError(int status, String text) {
        org.springframework.http.HttpRequest providerRequest = new org.springframework.http.HttpRequest() {
            @Override public HttpMethod getMethod() { return HttpMethod.GET; }
            @Override public URI getURI() { return URI.create(PROVIDER_URL); }
            @Override public HttpHeaders getHeaders() { return new HttpHeaders(); }
            @Override public java.util.Map<String, Object> getAttributes() { return new java.util.HashMap<>(); }
        };
        // Message carries the full provider URL, as when a client/proxy/decoder embeds it.
        return new WebClientResponseException(
                status + " " + text + " from GET " + PROVIDER_URL,
                status, text, new HttpHeaders(), new byte[0], StandardCharsets.UTF_8, providerRequest);
    }

    @SuppressWarnings("null")
    private static WebClientRequestException requestError() {
        return new WebClientRequestException(
                new ConnectException("Connection refused: " + PROVIDER_URL),
                HttpMethod.GET, URI.create(PROVIDER_URL), new HttpHeaders());
    }

    /** Message plus full throwable chain text of every captured event. */
    private List<String> renderedEvents() {
        return appender.list.stream().map(e -> {
            StringBuilder sb = new StringBuilder(e.getFormattedMessage());
            for (IThrowableProxy t = e.getThrowableProxy(); t != null; t = t.getCause()) {
                sb.append('\n').append(t.getClassName()).append(": ").append(t.getMessage());
            }
            return sb.toString();
        }).toList();
    }

    @Nested
    @DisplayName("WebClientResponseException")
    class ResponseErrors {

        @Test
        @DisplayName("500 do provedor: 502 na resposta, log com status e endpoint e sem a chave")
        void provider500() {
            ResponseEntity<ErrorResponse> response =
                    handler.handleWebClientError(responseError(500, "Internal Server Error"), request());

            assertThat(response.getStatusCode().value()).isEqualTo(502);
            assertThat(appender.list).hasSize(1);
            String log = renderedEvents().get(0);
            assertThat(log).doesNotContain(SECRET).doesNotContain("appid=");
            assertThat(log).contains("500").contains(ENDPOINT);
        }

        @Test
        @DisplayName("429 do provedor: 429 na resposta, log com status e endpoint e sem a chave")
        void provider429() {
            ResponseEntity<ErrorResponse> response =
                    handler.handleWebClientError(responseError(429, "Too Many Requests"), request());

            assertThat(response.getStatusCode().value()).isEqualTo(429);
            assertThat(appender.list).hasSize(1);
            String log = renderedEvents().get(0);
            assertThat(log).doesNotContain(SECRET).doesNotContain("appid=");
            assertThat(log).contains("429").contains(ENDPOINT);
        }
    }

    @Nested
    @DisplayName("WebClientRequestException")
    class RequestErrors {

        @Test
        @DisplayName("conexao recusada: 504 na resposta, log com tipo da causa e endpoint e sem a chave")
        void connectionRefused() {
            ResponseEntity<ErrorResponse> response =
                    handler.handleWebClientRequestError(requestError(), request());

            assertThat(response.getStatusCode().value()).isEqualTo(504);
            assertThat(appender.list).hasSize(1);
            String log = renderedEvents().get(0);
            assertThat(log).doesNotContain(SECRET).doesNotContain("appid=");
            assertThat(log).contains("ConnectException").contains(ENDPOINT);
        }
    }
}
