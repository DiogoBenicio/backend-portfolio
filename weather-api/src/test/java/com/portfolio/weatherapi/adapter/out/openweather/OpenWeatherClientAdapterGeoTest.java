package com.portfolio.weatherapi.adapter.out.openweather;

import com.portfolio.weatherapi.domain.model.GeoLocation;
import com.portfolio.weatherapi.domain.model.Weather;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientRequestException;
import org.springframework.web.reactive.function.client.WebClientResponseException;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("OpenWeatherClientAdapter — coordenadas e geocoding")
class OpenWeatherClientAdapterGeoTest {

    private static final String KEY = "chave-secreta-123";

    private HttpServer server;
    private final AtomicReference<String> lastUri = new AtomicReference<>();
    private volatile int status = 200;
    private volatile String body = "[]";
    private OpenWeatherClientAdapter adapter;

    @BeforeEach
    void setUp() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", ex -> {
            lastUri.set(ex.getRequestURI().toString());
            byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
            ex.getResponseHeaders().add("Content-Type", "application/json");
            ex.sendResponseHeaders(status, bytes.length);
            ex.getResponseBody().write(bytes);
            ex.close();
        });
        server.start();
        adapter = newAdapter(server.getAddress().getPort());
    }

    @AfterEach
    void tearDown() {
        server.stop(0);
    }

    private static OpenWeatherClientAdapter newAdapter(int port) {
        OpenWeatherProperties props = new OpenWeatherProperties();
        props.setApiKey(KEY);
        props.setBaseUrl("http://127.0.0.1:" + port + "/data/2.5");
        return new OpenWeatherClientAdapter(WebClient.builder(), props);
    }

    @Test
    @DisplayName("geoBaseUrl troca /data/2.5 por /geo/1.0 mantendo a origem")
    void shouldDeriveGeoBaseUrl() {
        assertThat(OpenWeatherClientAdapter.geoBaseUrl("https://api.openweathermap.org/data/2.5"))
                .isEqualTo("https://api.openweathermap.org/geo/1.0");
    }

    @Test
    @DisplayName("geoBaseUrl com URL de stub (OPENWEATHER_BASE_URL) deriva o geocoding da origem do stub")
    void shouldDeriveGeoBaseUrlFromStubOrigin() {
        assertThat(OpenWeatherClientAdapter.geoBaseUrl("http://wiremock:8080/data/2.5"))
                .isEqualTo("http://wiremock:8080/geo/1.0");
    }

    @Test
    @DisplayName("clima por coordenadas chama /data/2.5/weather com lat, lon e mapeia")
    void shouldFetchCurrentByCoords() {
        body = """
                {"name":"São Paulo","sys":{"country":"BR"},"coord":{"lat":-23.55,"lon":-46.63},
                 "weather":[{"description":"nublado","icon":"04d"}],
                 "main":{"temp":22.0,"feels_like":23.0,"humidity":70,"pressure":1015},
                 "wind":{"speed":10,"deg":180},"dt":1740830400}""";

        Weather w = adapter.fetchCurrentWeatherByCoords(-23.55, -46.63);

        assertThat(w.city()).isEqualTo("São Paulo");
        assertThat(w.country()).isEqualTo("BR");
        assertThat(w.temperature()).isEqualTo(22.0);
        assertThat(lastUri.get()).startsWith("/data/2.5/weather?")
                .contains("lat=-23.55", "lon=-46.63", "units=metric", "lang=pt_br");
    }

    @Test
    @DisplayName("geocodeDirect chama /geo/1.0/direct e usa local_names.pt quando existe")
    void shouldGeocodeDirect() {
        body = """
                [{"name":"Sao Paulo","local_names":{"pt":"São Paulo","en":"Sao Paulo"},
                  "lat":-23.55,"lon":-46.63,"country":"BR","state":"São Paulo"},
                 {"name":"Recife","lat":-8.05,"lon":-34.9,"country":"BR"}]""";

        List<GeoLocation> result = adapter.geocodeDirect("Sao Paulo", 6);

        assertThat(result).containsExactly(
                new GeoLocation("Sao Paulo", "São Paulo", "BR", "São Paulo", -23.55, -46.63),
                new GeoLocation("Recife", "Recife", "BR", null, -8.05, -34.9));
        assertThat(lastUri.get()).startsWith("/geo/1.0/direct?").contains("q=Sao", "limit=6");
    }

    @Test
    @DisplayName("geocodeReverse chama /geo/1.0/reverse e lista vazia vira lista vazia")
    void shouldGeocodeReverse() {
        body = "[]";

        assertThat(adapter.geocodeReverse(0.0, -30.0, 1)).isEmpty();
        assertThat(lastUri.get()).startsWith("/geo/1.0/reverse?").contains("lat=0.0", "lon=-30.0", "limit=1");
    }

    @Test
    @DisplayName("coordenadas pequenas não usam notação científica na query")
    void shouldNotUseScientificNotation() {
        body = "[]";

        adapter.geocodeReverse(0.0001, -0.0002, 1);

        assertThat(lastUri.get()).contains("lat=0.0001", "lon=-0.0002").doesNotContain("E-");
    }

    @Test
    @DisplayName("erros HTTP preservam o status e a mensagem não contém a chave")
    void shouldPropagateStatusWithoutLeakingKey() {
        for (int code : new int[]{401, 404, 429, 500}) {
            status = code;
            body = "{\"cod\":" + code + "}";

            assertThatThrownBy(() -> adapter.geocodeDirect("Recife", 6))
                    .isInstanceOfSatisfying(WebClientResponseException.class, ex -> {
                        assertThat(ex.getStatusCode().value()).isEqualTo(code);
                        assertThat(ex.getMessage()).doesNotContain(KEY);
                    });
            assertThatThrownBy(() -> adapter.geocodeReverse(1.0, 2.0, 1))
                    .isInstanceOf(WebClientResponseException.class);
            assertThatThrownBy(() -> adapter.fetchCurrentWeatherByCoords(1.0, 2.0))
                    .isInstanceOfSatisfying(WebClientResponseException.class,
                            ex -> assertThat(ex.getMessage()).doesNotContain(KEY));
        }
    }

    @Test
    @DisplayName("métodos antigos (clima atual por cidade) preservam o status e não vazam a chave")
    void shouldSanitizeErrorsOnLegacyMethods() {
        for (int code : new int[]{404, 429, 500}) {
            status = code;
            body = "{\"cod\":" + code + "}";

            assertThatThrownBy(() -> adapter.fetchCurrentWeather("Recife", null))
                    .isInstanceOfSatisfying(WebClientResponseException.class, ex -> {
                        assertThat(ex.getStatusCode().value()).isEqualTo(code);
                        assertThat(ex.getMessage()).doesNotContain(KEY);
                    });
        }
    }

    @Test
    @DisplayName("provedor inacessível lança WebClientRequestException sem a chave")
    void shouldThrowRequestExceptionWhenUnreachable() {
        server.stop(0);

        assertThatThrownBy(() -> adapter.geocodeDirect("Recife", 6))
                .isInstanceOfSatisfying(WebClientRequestException.class,
                        ex -> assertThat(ex.getMessage()).doesNotContain(KEY));
    }
}
