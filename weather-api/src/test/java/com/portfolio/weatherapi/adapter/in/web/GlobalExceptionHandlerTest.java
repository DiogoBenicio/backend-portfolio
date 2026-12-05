package com.portfolio.weatherapi.adapter.in.web;

import com.portfolio.weatherapi.application.dto.ErrorResponse;
import com.portfolio.weatherapi.domain.exception.ProviderResponseException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.ConstraintViolationException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.reactive.function.client.WebClientRequestException;
import org.springframework.web.reactive.function.client.WebClientResponseException;

import java.net.URI;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@DisplayName("GlobalExceptionHandler")
class GlobalExceptionHandlerTest {

    private GlobalExceptionHandler handler;
    private HttpServletRequest request;

    @BeforeEach
    void setUp() {
        handler = new GlobalExceptionHandler();
        request = new MockHttpServletRequest("GET", "/api/v1/weather/current");
    }

    @Test
    @DisplayName("ConstraintViolationException deve retornar 400 com mensagem de violação")
    void shouldReturn400ForConstraintViolation() {
        ConstraintViolation<?> violation = mock(ConstraintViolation.class);
        when(violation.getPropertyPath()).thenReturn(mock(jakarta.validation.Path.class));
        when(violation.getMessage()).thenReturn("não pode ser vazio");

        ConstraintViolationException ex = new ConstraintViolationException(Set.of(violation));
        ResponseEntity<ErrorResponse> response = handler.handleConstraintViolation(ex);

        ErrorResponse body = response.getBody();
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertNotNull(body);
        assertThat(body.status()).isEqualTo(400);
        assertThat(body.error()).isEqualTo("Validation Error");
    }

    @Test
    @DisplayName("MissingServletRequestParameterException deve retornar 400 com nome do parâmetro")
    void shouldReturn400ForMissingParam() {
        MissingServletRequestParameterException ex =
                new MissingServletRequestParameterException("city", "String");

        ResponseEntity<ErrorResponse> response = handler.handleMissingParam(ex, request);
        ErrorResponse body = response.getBody();

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertNotNull(body);
        assertThat(body.message()).contains("city");
    }

    @Test
    @DisplayName("WebClientResponseException 404 deve retornar 404 City Not Found")
    void shouldReturn404ForWebClientNotFound() {
        WebClientResponseException ex = WebClientResponseException.create(
                404, "Not Found", new org.springframework.http.HttpHeaders(), new byte[0], null);

        ResponseEntity<ErrorResponse> response = handler.handleWebClientError(ex, request);
        ErrorResponse body = response.getBody();

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertNotNull(body);
        assertThat(body.error()).isEqualTo("City Not Found");
    }

    @Test
    @DisplayName("WebClientResponseException 401 deve retornar 401 Unauthorized")
    void shouldReturn401ForWebClientUnauthorized() {
        WebClientResponseException ex = WebClientResponseException.create(
                401, "Unauthorized", new org.springframework.http.HttpHeaders(), new byte[0], null);

        ResponseEntity<ErrorResponse> response = handler.handleWebClientError(ex, request);
        ErrorResponse body = response.getBody();

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertNotNull(body);
        assertThat(body.error()).isEqualTo("Unauthorized");
    }

    @Test
    @DisplayName("WebClientResponseException 500 deve retornar 502 Bad Gateway")
    void shouldReturn502ForWebClientServerError() {
        WebClientResponseException ex = WebClientResponseException.create(
                500, "Internal Server Error", new org.springframework.http.HttpHeaders(), new byte[0], null);

        ResponseEntity<ErrorResponse> response = handler.handleWebClientError(ex, request);
        ErrorResponse body = response.getBody();

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_GATEWAY);
        assertNotNull(body);
        assertThat(body.status()).isEqualTo(502);
    }

    @Test
    @DisplayName("WebClientRequestException deve retornar 504 Gateway Timeout")
    void shouldReturn504ForWebClientRequestException() {
        @SuppressWarnings("null")
        WebClientRequestException ex = new WebClientRequestException(
                new RuntimeException("connection timeout"),
                org.springframework.http.HttpMethod.GET,
                URI.create("http://api.openweathermap.org"),
                new org.springframework.http.HttpHeaders());

        ResponseEntity<ErrorResponse> response = handler.handleWebClientRequestError(ex, request);
        ErrorResponse body = response.getBody();

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.GATEWAY_TIMEOUT);
        assertNotNull(body);
        assertThat(body.status()).isEqualTo(504);
    }

    @Test
    @DisplayName("ProviderResponseException (resposta vazia/inválida do provedor) deve retornar 502 em pt-BR")
    void shouldReturn502ForProviderResponse() {
        ProviderResponseException ex = new ProviderResponseException("OpenWeather retornou resposta vazia para: Recife");

        ResponseEntity<ErrorResponse> response = handler.handleProviderResponse(ex, request);
        ErrorResponse body = response.getBody();

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_GATEWAY);
        assertNotNull(body);
        assertThat(body.status()).isEqualTo(502);
        assertThat(body.message()).isEqualTo("O provedor de clima retornou uma resposta inválida. Tente novamente em instantes.");
        assertThat(body.message()).doesNotContain("Recife");
    }

    @Test
    @DisplayName("IllegalStateException genérica não vira 502: cai no handler geral (500)")
    void shouldReturn500ForGenericIllegalState() {
        ResponseEntity<ErrorResponse> response =
                handler.handleGeneral(new IllegalStateException("bug interno"), request);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR);
        ErrorResponse body = response.getBody();
        assertNotNull(body);
        assertThat(body.status()).isEqualTo(500);
        assertThat(body.message()).doesNotContain("bug interno");
    }

    @Test
    @DisplayName("ProviderResponseException é logada com stack trace")
    void shouldLogProviderResponseWithStackTrace() {
        ch.qos.logback.classic.Logger logger =
                (ch.qos.logback.classic.Logger) org.slf4j.LoggerFactory.getLogger(GlobalExceptionHandler.class);
        ch.qos.logback.core.read.ListAppender<ch.qos.logback.classic.spi.ILoggingEvent> appender =
                new ch.qos.logback.core.read.ListAppender<>();
        appender.start();
        logger.addAppender(appender);
        try {
            ProviderResponseException ex = new ProviderResponseException("vazio");
            handler.handleProviderResponse(ex, request);
            assertThat(appender.list).hasSize(1);
            assertThat(appender.list.get(0).getThrowableProxy()).isNotNull();
            assertThat(appender.list.get(0).getThrowableProxy().getMessage()).isEqualTo("vazio");
        } finally {
            logger.detachAppender(appender);
        }
    }

    @Test
    @DisplayName("IllegalArgumentException deve retornar 400 com a mensagem da exceção")
    void shouldReturn400ForIllegalArgument() {
        IllegalArgumentException ex = new IllegalArgumentException("Argumento inválido: days must be between 1 and 5");

        ResponseEntity<ErrorResponse> response = handler.handleIllegalArgument(ex);
        ErrorResponse body = response.getBody();

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertNotNull(body);
        assertThat(body.message()).isEqualTo("Argumento inválido: days must be between 1 and 5");
    }

    @Test
    @DisplayName("Exception genérica deve retornar 500 Internal Server Error")
    void shouldReturn500ForGenericException() {
        Exception ex = new RuntimeException("erro inesperado");

        ResponseEntity<ErrorResponse> response = handler.handleGeneral(ex, request);
        ErrorResponse body = response.getBody();

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR);
        assertNotNull(body);
        assertThat(body.status()).isEqualTo(500);
        assertThat(body.error()).isEqualTo("Internal Server Error");
    }
}
