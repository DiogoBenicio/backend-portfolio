package com.portfolio.weatherapi.adapter.in.web;

import com.portfolio.weatherapi.adapter.in.web.mapper.WeatherMapper;
import com.portfolio.weatherapi.application.dto.*;
import com.portfolio.weatherapi.domain.port.in.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/v1/weather")
@Validated
@Tag(name = "Weather", description = "Endpoints para consulta de dados meteorológicos")
public class WeatherController {

    private static final Duration MAX_SENSOR_RANGE = Duration.ofDays(7);

    private final GetCurrentWeatherUseCase getCurrentWeather;
    private final GetForecastUseCase getForecast;
    private final GetWeatherHistoryUseCase getWeatherHistory;
    private final RefreshWeatherUseCase refreshWeather;
    private final GetWeatherSensorsUseCase getWeatherSensors;
    private final GetWeatherCalendarUseCase getWeatherCalendar;
    private final PopulateWeatherUseCase populateWeather;
    private final GetWindFieldUseCase getWindField;
    private final GetDistinctCitiesUseCase getDistinctCities;
    private final GetCurrentWeatherByCoordsUseCase getCurrentWeatherByCoords;
    private final GeocodeCityUseCase geocodeCity;
    private final ReverseGeocodeUseCase reverseGeocode;
    private final WeatherMapper mapper;

    public WeatherController(
            GetCurrentWeatherUseCase getCurrentWeather,
            GetForecastUseCase getForecast,
            GetWeatherHistoryUseCase getWeatherHistory,
            RefreshWeatherUseCase refreshWeather,
            GetWeatherSensorsUseCase getWeatherSensors,
            GetWeatherCalendarUseCase getWeatherCalendar,
            PopulateWeatherUseCase populateWeather,
            GetWindFieldUseCase getWindField,
            GetDistinctCitiesUseCase getDistinctCities,
            GetCurrentWeatherByCoordsUseCase getCurrentWeatherByCoords,
            GeocodeCityUseCase geocodeCity,
            ReverseGeocodeUseCase reverseGeocode,
            WeatherMapper mapper
    ) {
        this.getCurrentWeather = getCurrentWeather;
        this.getForecast = getForecast;
        this.getWeatherHistory = getWeatherHistory;
        this.refreshWeather = refreshWeather;
        this.getWeatherSensors = getWeatherSensors;
        this.getWeatherCalendar = getWeatherCalendar;
        this.populateWeather = populateWeather;
        this.getWindField = getWindField;
        this.getDistinctCities = getDistinctCities;
        this.getCurrentWeatherByCoords = getCurrentWeatherByCoords;
        this.geocodeCity = geocodeCity;
        this.reverseGeocode = reverseGeocode;
        this.mapper = mapper;
    }

    // ─── city param validation ────────────────────────────────────────────────

    private static final String CITY_PATTERN = "[a-zA-ZÀ-ÿ0-9 ,.'\\-]+";
    private static final int CITY_MAX = 100;
    // /geocode aceita qualquer letra Unicode (Łódź, İstanbul); validado após o trim.
    private static final java.util.regex.Pattern GEOCODE_QUERY_PATTERN =
            java.util.regex.Pattern.compile("[\\p{L}\\p{M}0-9 ,.'\\-]+");

    // ─── existing endpoints ───────────────────────────────────────────────────

    @GetMapping("/current")
    @Operation(summary = "Clima atual")
    public ResponseEntity<CurrentWeatherResponse> getCurrent(
            @RequestParam @NotBlank @Size(max = CITY_MAX) @Pattern(regexp = CITY_PATTERN) String city,
            @RequestParam(required = false) String country
    ) {
        return ResponseEntity.ok(mapper.toResponse(getCurrentWeather.execute(city.trim(), country)));
    }

    @GetMapping("/forecast")
    @Operation(summary = "Previsão do tempo")
    public ResponseEntity<ForecastResponse> getForecast(
            @RequestParam @NotBlank @Size(max = CITY_MAX) @Pattern(regexp = CITY_PATTERN) String city,
            @RequestParam(defaultValue = "5") @Min(1) @Max(5) int days
    ) {
        return ResponseEntity.ok(mapper.toResponse(getForecast.execute(city.trim(), days)));
    }

    @GetMapping("/history")
    @Operation(summary = "Histórico de clima")
    public ResponseEntity<WeatherHistoryResponse> getHistory(
            @RequestParam @NotBlank @Size(max = CITY_MAX) @Pattern(regexp = CITY_PATTERN) String city,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size
    ) {
        Instant resolvedFrom = from != null ? from : Instant.now().minusSeconds(86400 * 7);
        Instant resolvedTo   = to   != null ? to   : Instant.now();
        return ResponseEntity.ok(mapper.toHistoryResponse(
                getWeatherHistory.execute(city.trim(), resolvedFrom, resolvedTo, page, size)
        ));
    }

    @GetMapping("/cities")
    @Operation(summary = "Cidades com dados")
    public ResponseEntity<List<String>> getCities() {
        return ResponseEntity.ok(getDistinctCities.execute());
    }

    @PostMapping("/refresh")
    @Operation(summary = "Forçar atualização")
    public ResponseEntity<CurrentWeatherResponse> refresh(
            @Valid @RequestBody RefreshRequest request
    ) {
        return ResponseEntity.ok(mapper.toResponse(refreshWeather.execute(request.city())));
    }

    // ─── new endpoints ────────────────────────────────────────────────────────

    @GetMapping("/sensors")
    @Operation(summary = "Série temporal de sensores",
               description = "Retorna dados de todos os sensores em série temporal. Janela máxima: 7 dias.")
    public ResponseEntity<SensorDataResponse> getSensors(
            @RequestParam @NotBlank @Size(max = CITY_MAX) @Pattern(regexp = CITY_PATTERN) String city,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to
    ) {
        if (from.isAfter(to)) {
            throw new IllegalArgumentException("'from' deve ser anterior a 'to'.");
        }
        if (Duration.between(from, to).compareTo(MAX_SENSOR_RANGE) > 0) {
            throw new IllegalArgumentException(
                    "Janela de consulta não pode exceder 7 dias. Reduza o intervalo entre 'from' e 'to'.");
        }
        var result = getWeatherSensors.execute(city.trim(), from, to);
        return ResponseEntity.ok(mapper.toSensorDataResponse(city.trim(), result.data(), result.partial()));
    }

    @GetMapping("/calendar")
    @Operation(summary = "Calendário de dados",
               description = "Retorna quais dias do mês possuem dados no banco de dados.")
    public ResponseEntity<CalendarResponse> getCalendar(
            @RequestParam @NotBlank @Size(max = CITY_MAX) @Pattern(regexp = CITY_PATTERN) String city,
            @RequestParam @Min(2020) @Max(2100) int year,
            @RequestParam @Min(1) @Max(12) int month
    ) {
        var days = getWeatherCalendar.execute(city.trim(), year, month);
        return ResponseEntity.ok(mapper.toCalendarResponse(city.trim(), year, month, days));
    }

    @GetMapping("/windfield")
    @Operation(summary = "Campo de vento e zonas de chuva",
               description = "Retorna vetores de vento (u, v) e zonas de chuva para as principais cidades brasileiras.")
    public ResponseEntity<WindFieldResponse> getWindField() {
        return ResponseEntity.ok(mapper.toWindFieldResponse(getWindField.execute()));
    }

    @PostMapping("/populate")
    @Operation(summary = "Popular dados de uma data",
               description = "Busca clima atual e persiste com o timestamp da data solicitada (snapshot).")
    public ResponseEntity<CurrentWeatherResponse> populate(
            @RequestParam @NotBlank @Size(max = CITY_MAX) @Pattern(regexp = CITY_PATTERN) String city,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date
    ) {
        if (date.isAfter(LocalDate.now())) {
            throw new IllegalArgumentException("Não é possível popular dados para datas futuras.");
        }
        var weather = populateWeather.execute(city.trim(), date);
        return ResponseEntity.ok(mapper.toResponse(weather));
    }

    @GetMapping("/current/by-coords")
    @Operation(summary = "Clima atual por coordenadas")
    public ResponseEntity<CurrentWeatherResponse> getCurrentByCoords(
            @RequestParam @DecimalMin("-90") @DecimalMax("90") double lat,
            @RequestParam @DecimalMin("-180") @DecimalMax("180") double lon
    ) {
        return ResponseEntity.ok(mapper.toResponse(getCurrentWeatherByCoords.execute(lat, lon)));
    }

    @GetMapping("/geocode")
    @Operation(summary = "Busca de cidades por nome",
               description = "Até 6 cidades sem duplicatas (nome normalizado + país).")
    public ResponseEntity<List<GeoLocationResponse>> geocode(
            @RequestParam @NotBlank String q
    ) {
        String query = q.trim();
        if (query.length() < 2 || query.length() > CITY_MAX) {
            throw new IllegalArgumentException("O termo de busca deve ter entre 2 e 100 caracteres.");
        }
        if (!GEOCODE_QUERY_PATTERN.matcher(query).matches()) {
            throw new IllegalArgumentException("O termo de busca contém caracteres inválidos.");
        }
        return ResponseEntity.ok(geocodeCity.execute(query).stream()
                .map(mapper::toGeoLocationResponse)
                .toList());
    }

    @GetMapping("/geocode/reverse")
    @Operation(summary = "Cidade mais próxima de um ponto")
    public ResponseEntity<List<GeoLocationResponse>> reverseGeocode(
            @RequestParam @DecimalMin("-90") @DecimalMax("90") double lat,
            @RequestParam @DecimalMin("-180") @DecimalMax("180") double lon
    ) {
        return ResponseEntity.ok(reverseGeocode.execute(lat, lon).stream()
                .map(mapper::toGeoLocationResponse)
                .toList());
    }
}
