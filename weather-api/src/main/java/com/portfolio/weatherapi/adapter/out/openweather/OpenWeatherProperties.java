package com.portfolio.weatherapi.adapter.out.openweather;

import jakarta.validation.constraints.NotBlank;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.lang.NonNull;
import org.springframework.stereotype.Component;
import org.springframework.validation.annotation.Validated;

@Component
@Validated
@ConfigurationProperties(prefix = "openweather")
public class OpenWeatherProperties {

    @NotBlank(message = "OPENWEATHER_API_KEY é obrigatória: defina a chave da OpenWeather no ambiente")
    @NonNull private String apiKey  = "";
    @NonNull private String baseUrl = "https://api.openweathermap.org/data/2.5";
    @NonNull private String units   = "metric";
    @NonNull private String lang    = "pt_br";

    @NonNull public String getApiKey() { return apiKey; }
    public void setApiKey(@NonNull String apiKey) { this.apiKey = apiKey; }

    @NonNull public String getBaseUrl() { return baseUrl; }
    public void setBaseUrl(@NonNull String baseUrl) { this.baseUrl = baseUrl; }

    @NonNull public String getUnits() { return units; }
    public void setUnits(@NonNull String units) { this.units = units; }

    @NonNull public String getLang() { return lang; }
    public void setLang(@NonNull String lang) { this.lang = lang; }
}
