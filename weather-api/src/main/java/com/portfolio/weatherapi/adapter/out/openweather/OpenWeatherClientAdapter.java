package com.portfolio.weatherapi.adapter.out.openweather;

import com.portfolio.weatherapi.adapter.out.openweather.dto.OpenWeatherCurrentResponse;
import com.portfolio.weatherapi.adapter.out.openweather.dto.OpenWeatherForecastResponse;
import com.portfolio.weatherapi.adapter.out.openweather.dto.OpenWeatherGeoResponse;
import com.portfolio.weatherapi.domain.exception.ProviderResponseException;
import com.portfolio.weatherapi.domain.model.CityWindData;
import com.portfolio.weatherapi.domain.model.Forecast;
import com.portfolio.weatherapi.domain.model.ForecastDay;
import com.portfolio.weatherapi.domain.model.GeoLocation;
import com.portfolio.weatherapi.domain.model.Weather;
import com.portfolio.weatherapi.domain.port.out.WeatherProviderClient;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatusCode;
import org.springframework.lang.NonNull;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.WebClientRequestException;
import org.springframework.web.reactive.function.client.WebClientResponseException;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.net.URI;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.concurrent.TimeoutException;
import java.util.function.Predicate;
import java.util.stream.Collectors;

@Component
public class OpenWeatherClientAdapter implements WeatherProviderClient {

    private static final Logger log = LoggerFactory.getLogger(OpenWeatherClientAdapter.class);
    private static final DateTimeFormatter FORECAST_FORMATTER = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    private static final String GEO_PATH = "/geo/1.0";
    /** Orçamento por chamada externa; garante corte mesmo com resposta lenta (streaming). */
    private static final Duration REQUEST_TIMEOUT = Duration.ofSeconds(6);
    /** Lambda (e não method reference) para não violar o @NonNull do Spring na análise de nulidade. */
    @NonNull
    private static final Predicate<HttpStatusCode> IS_ERROR = status -> status != null && status.isError();

    private final WebClient webClient;
    private final WebClient geoWebClient;
    private final OpenWeatherProperties properties;
    private final Duration timeout;

    /** Construtor de injeção — explícito porque há um segundo construtor (de teste). */
    @Autowired
    public OpenWeatherClientAdapter(WebClient.Builder webClientBuilder, OpenWeatherProperties properties) {
        this(webClientBuilder, properties, REQUEST_TIMEOUT);
    }

    /** Visível para testes: permite um timeout curto. */
    OpenWeatherClientAdapter(WebClient.Builder webClientBuilder, OpenWeatherProperties properties,
                             Duration timeout) {
        this.timeout = timeout;
        this.properties = properties;
        this.webClient = webClientBuilder
                .baseUrl(properties.getBaseUrl())
                .build();
        this.geoWebClient = webClientBuilder.clone()
                .baseUrl(geoBaseUrl(properties.getBaseUrl()))
                .build();
    }

    /** Deriva a base do geocoding (/geo/1.0) a partir da origem da base-url do clima (/data/2.5). */
    @NonNull
    static String geoBaseUrl(String baseUrl) {
        URI uri = URI.create(baseUrl);
        String port = uri.getPort() >= 0 ? ":" + uri.getPort() : "";
        return uri.getScheme() + "://" + uri.getHost() + port + GEO_PATH;
    }

    @Override
    public Weather fetchCurrentWeatherByCoords(double lat, double lon) {
        log.debug("Fetching current weather by coordinates");

        OpenWeatherCurrentResponse response = webClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/weather")
                        .queryParam("lat", plain(lat))
                        .queryParam("lon", plain(lon))
                        .queryParam("appid", properties.getApiKey())
                        .queryParam("units", properties.getUnits())
                        .queryParam("lang", properties.getLang())
                        .build())
                .retrieve()
                .onStatus(IS_ERROR, this::sanitizedError)
                .bodyToMono(OpenWeatherCurrentResponse.class)
                .transform(this::withTimeout)
                .block();

        if (response == null) {
            throw new ProviderResponseException("OpenWeather retornou resposta vazia para coordenadas");
        }
        return mapToWeather(response);
    }

    @Override
    public List<GeoLocation> geocodeDirect(String query, int limit) {
        log.debug("Geocoding direct (limit {})", limit);
        List<OpenWeatherGeoResponse> response = geoWebClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/direct")
                        .queryParam("q", query)
                        .queryParam("limit", limit)
                        .queryParam("appid", properties.getApiKey())
                        .build())
                .retrieve()
                .onStatus(IS_ERROR, this::sanitizedError)
                .bodyToFlux(OpenWeatherGeoResponse.class)
                .collectList()
                .transform(this::withTimeout)
                .block();
        return mapGeo(response);
    }

    @Override
    public List<GeoLocation> geocodeReverse(double lat, double lon, int limit) {
        log.debug("Geocoding reverse (limit {})", limit);
        List<OpenWeatherGeoResponse> response = geoWebClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/reverse")
                        .queryParam("lat", plain(lat))
                        .queryParam("lon", plain(lon))
                        .queryParam("limit", limit)
                        .queryParam("appid", properties.getApiKey())
                        .build())
                .retrieve()
                .onStatus(IS_ERROR, this::sanitizedError)
                .bodyToFlux(OpenWeatherGeoResponse.class)
                .collectList()
                .transform(this::withTimeout)
                .block();
        return mapGeo(response);
    }

    /**
     * Aplica o timeout explícito. O TimeoutException do Reactor é checked e viraria 500;
     * convertemos para WebClientRequestException (mapeada para 504), sem URL/query (appid).
     */
    private <T> Mono<T> withTimeout(Mono<T> mono) {
        return mono.timeout(timeout)
                .onErrorMap(TimeoutException.class, e -> new WebClientRequestException(
                        Objects.requireNonNull(e), Objects.requireNonNull(HttpMethod.GET),
                        Objects.requireNonNull(URI.create(properties.getBaseUrl())), new HttpHeaders()));
    }

    /** Mantém o status HTTP mas descarta URL (com appid) e corpo da mensagem de erro. */
    private Mono<Throwable> sanitizedError(org.springframework.web.reactive.function.client.ClientResponse resp) {
        return Mono.just(WebClientResponseException.create(
                resp.statusCode().value(), "OpenWeather error", resp.headers().asHttpHeaders(), new byte[0], null));
    }

    private List<GeoLocation> mapGeo(List<OpenWeatherGeoResponse> response) {
        if (response == null) return List.of();
        return response.stream()
                .map(r -> new GeoLocation(
                        r.name(),
                        r.localNames() != null && r.localNames().get("pt") != null
                                ? r.localNames().get("pt") : r.name(),
                        r.country(),
                        r.state(),
                        r.lat(),
                        r.lon()))
                .toList();
    }

    @Override
    public Weather fetchCurrentWeather(String city, String country) {
        String query = country != null ? city + "," + country : city;
        log.debug("Fetching current weather for: {}", query);

        OpenWeatherCurrentResponse response = webClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/weather")
                        .queryParam("q", query)
                        .queryParam("appid", properties.getApiKey())
                        .queryParam("units", properties.getUnits())
                        .queryParam("lang", properties.getLang())
                        .build())
                .retrieve()
                .onStatus(IS_ERROR, this::sanitizedError)
                .bodyToMono(OpenWeatherCurrentResponse.class)
                .transform(this::withTimeout)
                .block();

        if (response == null) {
            throw new ProviderResponseException("OpenWeather retornou resposta vazia para: " + query);
        }
        return mapToWeather(response);
    }

    @Override
    public Forecast fetchForecast(String city, int days) {
        log.debug("Fetching forecast for: {} ({} days)", city, days);

        OpenWeatherForecastResponse response = webClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/forecast")
                        .queryParam("q", city)
                        .queryParam("appid", properties.getApiKey())
                        .queryParam("units", properties.getUnits())
                        .queryParam("lang", properties.getLang())
                        .queryParam("cnt", days * 8) // API retorna de 3h em 3h (8x por dia)
                        .build())
                .retrieve()
                .onStatus(IS_ERROR, this::sanitizedError)
                .bodyToMono(OpenWeatherForecastResponse.class)
                .transform(this::withTimeout)
                .block();

        if (response == null) {
            throw new ProviderResponseException("OpenWeather retornou resposta vazia para forecast: " + city);
        }
        return mapToForecast(response, days);
    }

    @Override
    public List<Weather> fetchHourlySnapshots(String city) {
        log.debug("Fetching hourly snapshots for: {}", city);

        OpenWeatherForecastResponse response = webClient.get()
                .uri(uriBuilder -> uriBuilder
                        .path("/forecast")
                        .queryParam("q", city)
                        .queryParam("appid", properties.getApiKey())
                        .queryParam("units", properties.getUnits())
                        .queryParam("lang", properties.getLang())
                        .queryParam("cnt", 40) // máximo: 5 dias × 8 slots de 3h
                        .build())
                .retrieve()
                .onStatus(IS_ERROR, this::sanitizedError)
                .bodyToMono(OpenWeatherForecastResponse.class)
                .transform(this::withTimeout)
                .block();

        if (response == null || response.list() == null) return List.of();

        // BUG C5-A: null check for city()
        String cityName = response.city() != null && response.city().name() != null ? response.city().name() : "";
        String country  = response.city() != null && response.city().country() != null ? response.city().country() : "";
        double lat = response.city() != null && response.city().coord() != null ? response.city().coord().lat() : 0.0;
        double lon = response.city() != null && response.city().coord() != null ? response.city().coord().lon() : 0.0;

        return response.list().stream()
                .map(item -> {
                    String desc = item.weather() != null && !item.weather().isEmpty()
                            ? item.weather().get(0).description() : "";
                    String icon = item.weather() != null && !item.weather().isEmpty()
                            ? item.weather().get(0).icon() : "";
                    double rainfall = item.rain() != null && item.rain().threeHour() != null
                            ? item.rain().threeHour() : 0.0;
                    double windSpeed = item.wind() != null ? item.wind().speed() * 3.6 : 0.0;
                    String windDir   = item.wind() != null ? degToCompass(item.wind().deg()) : "N";

                    // BUG C5-B: null check for item.main()
                    double temp      = item.main() != null ? item.main().temp() : 0.0;
                    double feelsLike = item.main() != null ? item.main().feelsLike() : 0.0;
                    int humidity     = item.main() != null ? item.main().humidity() : 0;
                    int pressure     = item.main() != null ? item.main().pressure() : 0;

                    return new Weather(
                            cityName, country,
                            lat, lon,
                            temp, feelsLike,
                            humidity, pressure,
                            windSpeed, windDir,
                            desc, icon,
                            0, rainfall,
                            0.0, 0.0,
                            Instant.ofEpochSecond(item.dt())
                    );
                })
                .toList();
    }

    private Weather mapToWeather(OpenWeatherCurrentResponse r) {
        String description = r.weather() != null && !r.weather().isEmpty()
                ? r.weather().get(0).description() : "";
        String icon = r.weather() != null && !r.weather().isEmpty()
                ? r.weather().get(0).icon() : "";
        String windDir = degToCompass(r.wind() != null ? r.wind().deg() : 0);
        double rainfall = r.rain() != null && r.rain().oneHour() != null ? r.rain().oneHour() : 0.0;

        double temp      = r.main() != null ? r.main().temp()      : 0.0;
        double feelsLike = r.main() != null ? r.main().feelsLike() : 0.0;
        int    humidity  = r.main() != null ? r.main().humidity()  : 0;
        int    pressure  = r.main() != null ? r.main().pressure()  : 0;

        return Weather.of(
                r.name() != null ? r.name() : "",
                r.sys() != null ? r.sys().country() : "",
                r.coord() != null ? r.coord().lat() : 0.0,
                r.coord() != null ? r.coord().lon() : 0.0,
                temp,
                feelsLike,
                humidity,
                pressure,
                r.wind() != null ? r.wind().speed() * 3.6 : 0.0, // m/s → km/h
                windDir,
                description,
                icon,
                0, // UV index não disponível no endpoint básico
                rainfall
        );
    }

    private Forecast mapToForecast(OpenWeatherForecastResponse r, int days) {
        String cityName = r.city() != null && r.city().name() != null ? r.city().name() : "";
        String country  = r.city() != null && r.city().country() != null ? r.city().country() : "";

        if (r.list() == null || r.list().isEmpty()) {
            return new Forecast(cityName, country, List.of());
        }

        // Agrupa por dia e pega min/max/description do meio-dia
        Map<LocalDate, List<OpenWeatherForecastResponse.ForecastItem>> byDay = r.list().stream()
                .collect(Collectors.groupingBy(item -> {
                    // Usa o formatter definido para parse do dt_txt retornado pelo OpenWeather
                    return LocalDateTime.parse(item.dtTxt(), FORECAST_FORMATTER).toLocalDate();
                }, LinkedHashMap::new, Collectors.toList()));

        List<ForecastDay> forecastDays = byDay.entrySet().stream()
                .limit(days)
                .map(entry -> {
                    List<OpenWeatherForecastResponse.ForecastItem> items = entry.getValue();
                    // BUG C5-B: null check for i.main()
                    double tempMin = items.stream().mapToDouble(i -> i.main() != null ? i.main().tempMin() : 0.0).min().orElse(0);
                    double tempMax = items.stream().mapToDouble(i -> i.main() != null ? i.main().tempMax() : 0.0).max().orElse(0);
                    int humidity = (int) items.stream().mapToInt(i -> i.main() != null ? i.main().humidity() : 0).average().orElse(0);
                    double rainfall = items.stream()
                            .mapToDouble(i -> i.rain() != null && i.rain().threeHour() != null ? i.rain().threeHour() : 0)
                            .sum();
                    // Prefere o item do meio-dia para descrição/ícone
                    OpenWeatherForecastResponse.ForecastItem midday = items.stream()
                            .filter(i -> i.dtTxt().contains("12:00:00"))
                            .findFirst().orElse(items.get(items.size() / 2));
                    String description = midday.weather() != null && !midday.weather().isEmpty()
                            ? midday.weather().get(0).description() : "";
                    String icon = midday.weather() != null && !midday.weather().isEmpty()
                            ? midday.weather().get(0).icon() : "";

                    return new ForecastDay(entry.getKey(), tempMin, tempMax, humidity, description, icon, rainfall);
                })
                .toList();

        return new Forecast(cityName, country, forecastDays);
    }

    @Override
    public List<CityWindData> fetchWindFieldData(List<String> cities) {
        log.debug("Fetching wind field data for {} cities in parallel", cities.size());

        return Flux.fromIterable(cities)
                .flatMap(city -> webClient.get()
                        .uri(uriBuilder -> uriBuilder
                                .path("/weather")
                                .queryParam("q", city)
                                .queryParam("appid", properties.getApiKey())
                                .queryParam("units", properties.getUnits())
                                .build())
                        .retrieve()
                        .onStatus(IS_ERROR, this::sanitizedError)
                        .bodyToMono(OpenWeatherCurrentResponse.class)
                        .timeout(timeout)
                        .filter(r -> r.wind() != null && r.coord() != null)
                        .map(r -> {
                            double speedMs = r.wind().speed();
                            int deg = r.wind().deg();
                            double rad = (deg * Math.PI) / 180.0;
                            double u = -speedMs * Math.sin(rad);
                            double v = -speedMs * Math.cos(rad);
                            double rain = r.rain() != null && r.rain().oneHour() != null
                                    ? r.rain().oneHour() : 0.0;
                            return new CityWindData(r.name() != null ? r.name() : "", r.coord().lat(), r.coord().lon(), u, v, rain);
                        })
                        .onErrorResume(ex -> {
                            log.warn("Failed to fetch wind data for city '{}': {}", city, ex.getClass().getSimpleName());
                            return Mono.empty();
                        }), 3) // maxConcurrency = 3 to avoid rate-limit 429
                // teto global (2x o timeout por chamada): encerra o fluxo preservando o que já chegou,
                // para ficar abaixo do timeout do gateway (15 s) mesmo com cidades lentas
                .take(timeout.multipliedBy(2))
                .collectList()
                .blockOptional()
                .orElseGet(List::of);
    }

    private String degToCompass(int deg) {
        String[] dirs = {"N", "NE", "E", "SE", "S", "SW", "W", "NW"};
        // BUG M4: use +8 to guarantee positive index for negative degree values
        return dirs[((int) Math.round(deg / 45.0) % 8 + 8) % 8];
    }

    /** Evita notação científica (1.0E-4) que o OpenWeather não aceita em lat/lon. */
    private static String plain(double value) {
        return java.math.BigDecimal.valueOf(value).toPlainString();
    }
}
