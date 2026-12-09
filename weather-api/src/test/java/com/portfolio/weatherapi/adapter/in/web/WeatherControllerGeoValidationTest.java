package com.portfolio.weatherapi.adapter.in.web;

import com.portfolio.weatherapi.adapter.in.web.mapper.WeatherMapper;
import com.portfolio.weatherapi.application.dto.CurrentWeatherResponse;
import com.portfolio.weatherapi.domain.model.Weather;
import com.portfolio.weatherapi.domain.port.in.*;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Validação HTTP dos endpoints de geocoding e clima por coordenadas. Usa MockMvc com
 * Bean Validation ativa (o teste unitário vizinho chama o controller direto e não
 * exercita as anotações). Os use cases e o mapper são mockados.
 */
@WebMvcTest(WeatherController.class)
@DisplayName("WeatherController — geocoding e clima por coordenadas (validação HTTP)")
class WeatherControllerGeoValidationTest {

    @Autowired private MockMvc mvc;

    @MockitoBean private GetCurrentWeatherUseCase getCurrentWeather;
    @MockitoBean private GetForecastUseCase getForecast;
    @MockitoBean private GetWeatherHistoryUseCase getWeatherHistory;
    @MockitoBean private RefreshWeatherUseCase refreshWeather;
    @MockitoBean private GetWeatherSensorsUseCase getWeatherSensors;
    @MockitoBean private GetWeatherCalendarUseCase getWeatherCalendar;
    @MockitoBean private PopulateWeatherUseCase populateWeather;
    @MockitoBean private GetWindFieldUseCase getWindField;
    @MockitoBean private GetDistinctCitiesUseCase getDistinctCities;
    @MockitoBean private GetCurrentWeatherByCoordsUseCase getCurrentWeatherByCoords;
    @MockitoBean private GeocodeCityUseCase geocodeCity;
    @MockitoBean private ReverseGeocodeUseCase reverseGeocode;
    @MockitoBean private WeatherMapper mapper;

    private static Weather weather() {
        return new Weather("São Paulo", "BR", -23.55, -46.63,
                22.0, 23.0, 70, 1015, 10.0, "S",
                "nublado", "04d", 3, 0.5, 0.0, 0.0, Instant.parse("2025-03-01T12:00:00Z"));
    }

    private static CurrentWeatherResponse response() {
        return new CurrentWeatherResponse("São Paulo", "BR", -23.55, -46.63,
                22.0, 23.0, 70, 1015, 10.0, "S",
                "nublado", "04d", 3, 0.5, Instant.parse("2025-03-01T12:00:00Z"));
    }

    @Nested
    @DisplayName("GET /geocode")
    class Geocode {

        @Test
        @DisplayName("P0: q com 1 caractere retorna 400 e não chama o use case")
        void shouldReject400ForShortQuery() throws Exception {
            mvc.perform(get("/api/v1/weather/geocode").param("q", "a"))
                    .andExpect(status().isBadRequest());

            verifyNoInteractions(geocodeCity);
        }

        @Test
        @DisplayName("q com 1 caractere útil e espaço (\"a \") retorna 400 após o trim")
        void shouldReject400ForShortQueryAfterTrim() throws Exception {
            mvc.perform(get("/api/v1/weather/geocode").param("q", "a "))
                    .andExpect(status().isBadRequest());

            verifyNoInteractions(geocodeCity);
        }

        @Test
        @DisplayName("letras Unicode (Łódź, İstanbul) são aceitas")
        void shouldAcceptUnicodeLetters() throws Exception {
            when(geocodeCity.execute(anyString())).thenReturn(List.of());

            mvc.perform(get("/api/v1/weather/geocode").param("q", "Łódź")).andExpect(status().isOk());
            mvc.perform(get("/api/v1/weather/geocode").param("q", "İstanbul")).andExpect(status().isOk());

            verify(geocodeCity).execute("Łódź");
            verify(geocodeCity).execute("İstanbul");
        }

        @Test
        @DisplayName("q=<script> retorna 400")
        void shouldRejectMarkup() throws Exception {
            mvc.perform(get("/api/v1/weather/geocode").param("q", "<script>"))
                    .andExpect(status().isBadRequest());

            verifyNoInteractions(geocodeCity);
        }

        @Test
        @DisplayName("P1: q em branco retorna 400")
        void shouldReject400ForBlankQuery() throws Exception {
            mvc.perform(get("/api/v1/weather/geocode").param("q", "   "))
                    .andExpect(status().isBadRequest());

            verifyNoInteractions(geocodeCity);
        }

        @Test
        @DisplayName("P1: q com mais de 100 caracteres retorna 400")
        void shouldReject400ForTooLongQuery() throws Exception {
            mvc.perform(get("/api/v1/weather/geocode").param("q", "a".repeat(101)))
                    .andExpect(status().isBadRequest());

            verifyNoInteractions(geocodeCity);
        }

        @Test
        @DisplayName("P0: q com caracteres fora do padrão de cidade retorna 400")
        void shouldReject400ForInvalidCharacters() throws Exception {
            mvc.perform(get("/api/v1/weather/geocode").param("q", "<script>"))
                    .andExpect(status().isBadRequest());

            verifyNoInteractions(geocodeCity);
        }

        @Test
        @DisplayName("P0: q válido retorna 200 e passa o termo trimado ao use case")
        void shouldReturn200AndTrimQuery() throws Exception {
            when(geocodeCity.execute("Uberl")).thenReturn(List.of());

            mvc.perform(get("/api/v1/weather/geocode").param("q", "  Uberl  "))
                    .andExpect(status().isOk())
                    .andExpect(content().json("[]"));

            verify(geocodeCity).execute("Uberl");
        }

        @Test
        @DisplayName("P1: q com exatamente 2 caracteres é aceito")
        void shouldAcceptMinimumLength() throws Exception {
            when(geocodeCity.execute("Sp")).thenReturn(List.of());

            mvc.perform(get("/api/v1/weather/geocode").param("q", "Sp"))
                    .andExpect(status().isOk());
        }
    }

    @Nested
    @DisplayName("GET /geocode/reverse")
    class ReverseGeocodeEndpoint {

        @Test
        @DisplayName("P0: lat=95 retorna 400 e não chama o use case")
        void shouldReject400ForLatitudeAbove90() throws Exception {
            mvc.perform(get("/api/v1/weather/geocode/reverse").param("lat", "95").param("lon", "-48.27"))
                    .andExpect(status().isBadRequest());

            verifyNoInteractions(reverseGeocode);
        }

        @Test
        @DisplayName("P0: lon=200 retorna 400")
        void shouldReject400ForLongitudeAbove180() throws Exception {
            mvc.perform(get("/api/v1/weather/geocode/reverse").param("lat", "-18.91").param("lon", "200"))
                    .andExpect(status().isBadRequest());

            verifyNoInteractions(reverseGeocode);
        }

        @Test
        @DisplayName("P1: lat=-91 retorna 400")
        void shouldReject400ForLatitudeBelowMinus90() throws Exception {
            mvc.perform(get("/api/v1/weather/geocode/reverse").param("lat", "-91").param("lon", "0"))
                    .andExpect(status().isBadRequest());

            verifyNoInteractions(reverseGeocode);
        }

        @Test
        @DisplayName("P0: coordenadas válidas retornam 200 e delegam ao use case")
        void shouldReturn200ForValidCoordinates() throws Exception {
            when(reverseGeocode.execute(-18.91, -48.27)).thenReturn(List.of());

            mvc.perform(get("/api/v1/weather/geocode/reverse").param("lat", "-18.91").param("lon", "-48.27"))
                    .andExpect(status().isOk())
                    .andExpect(content().json("[]"));

            verify(reverseGeocode).execute(-18.91, -48.27);
        }

        @Test
        @DisplayName("P1: limites lat=90 e lon=-180 são aceitos")
        void shouldAcceptBoundaryValues() throws Exception {
            when(reverseGeocode.execute(90.0, -180.0)).thenReturn(List.of());

            mvc.perform(get("/api/v1/weather/geocode/reverse").param("lat", "90").param("lon", "-180"))
                    .andExpect(status().isOk());
        }
    }

    @Nested
    @DisplayName("GET /current/by-coords")
    class CurrentByCoords {

        @Test
        @DisplayName("P0: lat=95 retorna 400 e não chama o use case")
        void shouldReject400ForLatitudeAbove90() throws Exception {
            mvc.perform(get("/api/v1/weather/current/by-coords").param("lat", "95").param("lon", "-46.63"))
                    .andExpect(status().isBadRequest());

            verifyNoInteractions(getCurrentWeatherByCoords);
        }

        @Test
        @DisplayName("P0: lon=200 retorna 400")
        void shouldReject400ForLongitudeAbove180() throws Exception {
            mvc.perform(get("/api/v1/weather/current/by-coords").param("lat", "-23.55").param("lon", "200"))
                    .andExpect(status().isBadRequest());

            verifyNoInteractions(getCurrentWeatherByCoords);
        }

        @Test
        @DisplayName("P1: parâmetro lon ausente retorna 400")
        void shouldReject400ForMissingParam() throws Exception {
            mvc.perform(get("/api/v1/weather/current/by-coords").param("lat", "-23.55"))
                    .andExpect(status().isBadRequest());

            verifyNoInteractions(getCurrentWeatherByCoords);
        }

        @Test
        @DisplayName("P0: coordenadas válidas retornam 200 com o clima mapeado")
        void shouldReturn200ForValidCoordinates() throws Exception {
            Weather weather = weather();
            when(getCurrentWeatherByCoords.execute(-23.55, -46.63)).thenReturn(weather);
            when(mapper.toResponse(weather)).thenReturn(response());

            mvc.perform(get("/api/v1/weather/current/by-coords").param("lat", "-23.55").param("lon", "-46.63"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.city").value("São Paulo"))
                    .andExpect(jsonPath("$.temperature").value(22.0));

            verify(getCurrentWeatherByCoords).execute(-23.55, -46.63);
        }
    }
}
