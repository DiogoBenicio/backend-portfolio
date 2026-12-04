package com.portfolio.weatherapi.domain.model;

public record GeoLocation(
        String name,
        String localName,
        String country,
        String state,
        double latitude,
        double longitude
) {}
