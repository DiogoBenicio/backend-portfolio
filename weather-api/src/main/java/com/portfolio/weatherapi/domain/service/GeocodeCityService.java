package com.portfolio.weatherapi.domain.service;

import com.portfolio.weatherapi.domain.model.GeoLocation;
import com.portfolio.weatherapi.domain.port.in.GeocodeCityUseCase;
import com.portfolio.weatherapi.domain.port.out.WeatherProviderClient;
import com.portfolio.weatherapi.domain.support.TtlCache;

import java.time.Clock;
import java.time.Duration;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

public class GeocodeCityService implements GeocodeCityUseCase {

    private static final int PROVIDER_LIMIT = 6;
    private static final Duration TTL = Duration.ofHours(24);
    private static final int MAX_SIZE = 1000;

    private final WeatherProviderClient providerClient;
    private final TtlCache<String, List<GeoLocation>> cache;

    public GeocodeCityService(WeatherProviderClient providerClient, Clock clock) {
        this.providerClient = providerClient;
        this.cache = new TtlCache<>(TTL, MAX_SIZE, clock);
    }

    @Override
    public List<GeoLocation> execute(String query) {
        return cache.getOrCompute(GeoKeys.normalize(query), () -> deduplicate(
                providerClient.geocodeDirect(query, PROVIDER_LIMIT)));
    }

    private static List<GeoLocation> deduplicate(List<GeoLocation> locations) {
        Set<String> seen = new HashSet<>();
        Map<String, GeoLocation> unique = new LinkedHashMap<>();
        for (GeoLocation location : locations) {
            String key = GeoKeys.normalize(location.name()) + "|" + location.country();
            if (seen.add(key)) {
                unique.put(key, location);
            }
        }
        return List.copyOf(unique.values());
    }
}
