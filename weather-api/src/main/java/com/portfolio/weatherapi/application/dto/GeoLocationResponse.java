package com.portfolio.weatherapi.application.dto;

public record GeoLocationResponse(
        String name,
        String localName,
        String country,
        String state,
        double latitude,
        double longitude
) {}
