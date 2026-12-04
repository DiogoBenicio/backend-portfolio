package com.portfolio.weatherapi.domain.service;

import com.portfolio.weatherapi.domain.model.GeoLocation;
import com.portfolio.weatherapi.domain.port.in.ReverseGeocodeUseCase;
import com.portfolio.weatherapi.domain.port.out.WeatherProviderClient;
import com.portfolio.weatherapi.domain.support.TtlCache;

import java.time.Clock;
import java.time.Duration;
import java.util.List;

public class ReverseGeocodeService implements ReverseGeocodeUseCase {

    private static final int PROVIDER_LIMIT = 1;
    private static final Duration TTL = Duration.ofHours(24);
    private static final int MAX_SIZE = 1000;

    private final WeatherProviderClient providerClient;
    private final TtlCache<String, List<GeoLocation>> cache;

    public ReverseGeocodeService(WeatherProviderClient providerClient, Clock clock) {
        this.providerClient = providerClient;
        this.cache = new TtlCache<>(TTL, MAX_SIZE, clock);
    }

    @Override
    public List<GeoLocation> execute(double latitude, double longitude) {
        return cache.getOrCompute(GeoKeys.cell(latitude, longitude),
                () -> List.copyOf(providerClient.geocodeReverse(latitude, longitude, PROVIDER_LIMIT)));
    }
}
