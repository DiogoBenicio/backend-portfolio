package com.portfolio.weatherapi.domain.service;

import com.portfolio.weatherapi.domain.model.Weather;
import com.portfolio.weatherapi.domain.port.in.GetCurrentWeatherByCoordsUseCase;
import com.portfolio.weatherapi.domain.port.out.WeatherProviderClient;
import com.portfolio.weatherapi.domain.support.TtlCache;

import java.time.Clock;
import java.time.Duration;

/** Clima por coordenadas: cache de 10 min por célula de 2 casas decimais; nunca persiste (D5). */
public class GetCurrentWeatherByCoordsService implements GetCurrentWeatherByCoordsUseCase {

    private static final Duration TTL = Duration.ofMinutes(10);
    private static final int MAX_SIZE = 500;

    private final WeatherProviderClient providerClient;
    private final TtlCache<String, Weather> cache;

    public GetCurrentWeatherByCoordsService(WeatherProviderClient providerClient, Clock clock) {
        this.providerClient = providerClient;
        this.cache = new TtlCache<>(TTL, MAX_SIZE, clock);
    }

    @Override
    public Weather execute(double latitude, double longitude) {
        return cache.getOrCompute(GeoKeys.cell(latitude, longitude),
                () -> providerClient.fetchCurrentWeatherByCoords(latitude, longitude));
    }
}
