package com.portfolio.weatherapi.domain.service;

import java.text.Normalizer;
import java.util.Locale;

final class GeoKeys {

    private GeoKeys() {}

    /** Célula de 2 casas decimais (~1 km). */
    static String cell(double latitude, double longitude) {
        return Math.round(latitude * 100) + "," + Math.round(longitude * 100);
    }

    /** Sem acento, minúsculo e sem espaços nas pontas. */
    static String normalize(String text) {
        if (text == null) return "";
        return Normalizer.normalize(text, Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "")
                .toLowerCase(Locale.ROOT)
                .trim();
    }
}
