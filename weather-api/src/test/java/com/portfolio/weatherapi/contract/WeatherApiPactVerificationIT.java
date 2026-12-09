package com.portfolio.weatherapi.contract;

import au.com.dius.pact.provider.junit5.HttpTestTarget;
import au.com.dius.pact.provider.junit5.PactVerificationContext;
import au.com.dius.pact.provider.junit5.PactVerificationInvocationContextProvider;
import au.com.dius.pact.provider.junitsupport.Provider;
import au.com.dius.pact.provider.junitsupport.State;
import au.com.dius.pact.provider.junitsupport.loader.PactFolder;
import com.portfolio.weatherapi.adapter.out.postgres.WeatherEntity;
import com.portfolio.weatherapi.adapter.out.postgres.WeatherJpaRepository;
import com.portfolio.weatherapi.domain.model.Forecast;
import com.portfolio.weatherapi.domain.model.ForecastDay;
import com.portfolio.weatherapi.domain.model.GeoLocation;
import com.portfolio.weatherapi.domain.model.Weather;
import com.portfolio.weatherapi.domain.port.out.HistoricalWeatherClient;
import com.portfolio.weatherapi.domain.port.out.WeatherProviderClient;
import com.portfolio.weatherapi.support.AbstractPostgresIT;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.TestTemplate;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.core.Ordered;
import org.springframework.lang.NonNull;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.io.IOException;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

/**
 * Verifica o pact {@code frontend-weather-api} (contracts/pacts) contra a weather-api real:
 * controllers, mapper e adapter JPA sobre PostgreSQL 15. Só as dependências externas
 * (OpenWeather/Open-Meteo) são dobradas, nos limites dos ports.
 * Os pacts usam o path público /api/weather/*; o filtro abaixo aplica a reescrita do gateway.
 */
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "openweather.api-key=test-key")
@Provider("weather-api")
@PactFolder("../contracts/pacts")
class WeatherApiPactVerificationIT extends AbstractPostgresIT {

    private static final String CITY = "Uberlândia";
    private static final Instant FIRST_SLOT = Instant.parse("2025-08-01T00:00:00Z");

    @LocalServerPort private int port;
    @Autowired private WeatherJpaRepository repository;
    @MockitoBean private WeatherProviderClient providerClient;
    @MockitoBean private HistoricalWeatherClient historicalClient;

    @BeforeEach
    void setUp(PactVerificationContext context) {
        repository.deleteAll();
        context.setTarget(new HttpTestTarget("localhost", port));
    }

    @TestTemplate
    @ExtendWith(PactVerificationInvocationContextProvider.class)
    void verifyPact(PactVerificationContext context) {
        context.verifyInteraction();
    }

    /**
     * Aplica no servidor a mesma regra do gateway (PATH_REWRITES em gateway-api/src/config/routeConfig.ts):
     * /api/weather/* → /api/v1/weather/*. O pact usa o path público; o teste pactRouting do gateway
     * mantém as duas pontas iguais. (O @TargetRequestFilter do pact-jvm 4.6 não é aplicado pelo
     * HttpTestTarget, por isso a reescrita fica num filtro servlet só de teste.)
     */
    @TestConfiguration
    static class GatewayRewriteConfig {
        @Bean
        FilterRegistrationBean<OncePerRequestFilter> gatewayRewriteFilter() {
            OncePerRequestFilter filter = new OncePerRequestFilter() {
                @Override
                protected void doFilterInternal(@NonNull HttpServletRequest request, @NonNull HttpServletResponse response,
                                                @NonNull FilterChain chain) throws ServletException, IOException {
                    String uri = request.getRequestURI();
                    if (!uri.startsWith("/api/weather/")) {
                        chain.doFilter(request, response);
                        return;
                    }
                    String internal = uri.replaceFirst("^/api/weather/", "/api/v1/weather/");
                    chain.doFilter(new HttpServletRequestWrapper(request) {
                        @Override public String getRequestURI() { return internal; }
                        @Override public String getServletPath() { return internal; }
                    }, response);
                }
            };
            FilterRegistrationBean<OncePerRequestFilter> registration = new FilterRegistrationBean<>(filter);
            registration.setOrder(Ordered.HIGHEST_PRECEDENCE);
            return registration;
        }
    }

    // ─── estados de provedor (nomes idênticos aos do consumidor) ──────────────

    @State("o provedor de clima conhece Uberlândia")
    void providerKnowsCity() {
        when(providerClient.fetchCurrentWeather(CITY, "BR")).thenReturn(weatherAt(FIRST_SLOT));
    }

    @State("o provedor de clima conhece as coordenadas -18.9,-48.3")
    void providerKnowsCoords() {
        when(providerClient.fetchCurrentWeatherByCoords(-18.9, -48.3)).thenReturn(weatherAt(FIRST_SLOT));
    }

    @State("o geocoding encontra Uberlândia")
    void geocodingFindsCity() {
        List<GeoLocation> found = List.of(new GeoLocation(CITY, CITY, "BR", "Minas Gerais", -18.9, -48.3));
        when(providerClient.geocodeDirect(eq("Uberl"), anyInt())).thenReturn(found);
        when(providerClient.geocodeReverse(eq(-18.9), eq(-48.3), anyInt())).thenReturn(found);
    }

    @State("o provedor tem previsão para Uberlândia")
    void providerHasForecast() {
        when(providerClient.fetchForecast(CITY, 3)).thenReturn(new Forecast(CITY, "BR", List.of(
                new ForecastDay(LocalDate.parse("2025-08-02"), 15.0, 28.0, 55, "céu limpo", "01d", 0.0))));
    }

    @State("existem leituras de Uberlândia em 2025-08-01")
    void readingsExist() {
        // 00h..04h: cobre a janela de /sensors (00h-03h) sem disparar gap-fill no provedor
        for (int hour = 0; hour <= 4; hour++) {
            Instant ts = FIRST_SLOT.plusSeconds(3600L * hour);
            repository.save(WeatherEntity.builder()
                    .id("uberlandia-2025-08-01-0" + hour)
                    .city(CITY).country("BR").latitude(-18.9).longitude(-48.3)
                    .temperature(22.5).feelsLike(23.1).humidity(60).pressure(1012)
                    .windSpeed(15.0).windDirection("NE").description("ensolarado").icon("01d")
                    .uvIndex(5).rainfall(0.0).dewPoint(0.0).radiation(0.0)
                    .timestamp(ts).build());
        }
    }

    private static Weather weatherAt(Instant ts) {
        return new Weather(CITY, "BR", -18.9, -48.3, 22.5, 23.1, 60, 1012, 15.0, "NE",
                "ensolarado", "01d", 5, 0.0, 0.0, 0.0, ts);
    }
}
