package com.portfolio.weatherapi.adapter.out.openweather.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.Map;

@JsonIgnoreProperties(ignoreUnknown = true)
public record OpenWeatherGeoResponse(
        String name,
        @JsonProperty("local_names") Map<String, String> localNames,
        double lat,
        double lon,
        String country,
        String state
) {}
