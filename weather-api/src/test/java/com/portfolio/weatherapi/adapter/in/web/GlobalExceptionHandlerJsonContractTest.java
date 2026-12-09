package com.portfolio.weatherapi.adapter.in.web;

import com.portfolio.weatherapi.adapter.in.web.mapper.WeatherMapper;
import com.portfolio.weatherapi.domain.port.in.*;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.reactive.function.client.WebClientResponseException;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Fixa o JSON de erro {status, error, message, timestamp} pela pilha HTTP real (MockMvc + Jackson do Boot).
 * Os pacts só cobrem 200; aqui ficam o 400 de validação e o 404 de cidade inexistente.
 */
@WebMvcTest(WeatherController.class)
@DisplayName("Contrato JSON de erro — GlobalExceptionHandler via MockMvc")
class GlobalExceptionHandlerJsonContractTest {

    private static final String ISO_INSTANT = "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d+)?Z$";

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

    @Test
    @DisplayName("400 de validação: {status:400, error:'Validation Error', message, timestamp ISO}")
    void validationErrorJson() throws Exception {
        mvc.perform(get("/api/v1/weather/current").param("city", "<script>"))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith("application/json"))
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.error").value("Validation Error"))
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("city")))
                .andExpect(jsonPath("$.timestamp").value(org.hamcrest.Matchers.matchesPattern(ISO_INSTANT)))
                .andExpect(jsonPath("$.length()").value(4));
    }

    @Test
    @DisplayName("400 de parâmetro ausente: mensagem exata em pt-BR")
    void missingParamJson() throws Exception {
        mvc.perform(get("/api/v1/weather/current"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.error").value("Bad Request"))
                .andExpect(jsonPath("$.message").value("Parâmetro obrigatório ausente: 'city'"))
                .andExpect(jsonPath("$.timestamp").value(org.hamcrest.Matchers.matchesPattern(ISO_INSTANT)));
    }

    @Test
    @DisplayName("404 do provedor: {status:404, error:'City Not Found', message pt-BR}")
    void cityNotFoundJson() throws Exception {
        when(getCurrentWeather.execute(any(), any())).thenThrow(
                WebClientResponseException.create(404, "Not Found", null, null, null));

        mvc.perform(get("/api/v1/weather/current").param("city", "Cidadeinexistente"))
                .andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith("application/json"))
                .andExpect(jsonPath("$.status").value(404))
                .andExpect(jsonPath("$.error").value("City Not Found"))
                .andExpect(jsonPath("$.message").value("Cidade não encontrada na OpenWeather API"))
                .andExpect(jsonPath("$.timestamp").value(org.hamcrest.Matchers.matchesPattern(ISO_INSTANT)))
                .andExpect(jsonPath("$.length()").value(4));
    }
}
