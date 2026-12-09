package com.portfolio.weatherapi.config;

import com.portfolio.weatherapi.domain.port.in.*;
import com.portfolio.weatherapi.domain.port.out.HistoricalWeatherClient;
import com.portfolio.weatherapi.domain.port.out.WeatherDataRepository;
import com.portfolio.weatherapi.domain.port.out.WeatherProviderClient;
import com.portfolio.weatherapi.domain.service.*;
import com.portfolio.weatherapi.domain.service.GetDistinctCitiesService;
import com.portfolio.weatherapi.domain.service.GetWeatherCalendarService;
import com.portfolio.weatherapi.domain.service.GetWeatherSensorsService;
import com.portfolio.weatherapi.domain.service.PopulateWeatherService;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Clock;

@Configuration
public class UseCaseConfig {

    @Bean
    public GetCurrentWeatherUseCase getCurrentWeatherUseCase(
            WeatherProviderClient client, WeatherDataRepository repository) {
        return new GetCurrentWeatherService(client, repository);
    }

    @Bean
    public GetForecastUseCase getForecastUseCase(WeatherProviderClient client) {
        return new GetForecastService(client);
    }

    @Bean
    public GetWeatherHistoryUseCase getWeatherHistoryUseCase(WeatherDataRepository repository) {
        return new GetWeatherHistoryService(repository);
    }

    @Bean
    public RefreshWeatherUseCase refreshWeatherUseCase(
            WeatherProviderClient client, WeatherDataRepository repository) {
        return new RefreshWeatherService(client, repository);
    }

    @Bean
    public GetWeatherSensorsUseCase getWeatherSensorsUseCase(
            WeatherDataRepository repository, WeatherProviderClient client,
            HistoricalWeatherClient historicalClient) {
        return new GetWeatherSensorsService(repository, client, historicalClient);
    }

    @Bean
    public GetWeatherCalendarUseCase getWeatherCalendarUseCase(WeatherDataRepository repository) {
        return new GetWeatherCalendarService(repository);
    }

    @Bean
    public PopulateWeatherUseCase populateWeatherUseCase(
            WeatherProviderClient client, HistoricalWeatherClient historicalClient,
            WeatherDataRepository repository) {
        return new PopulateWeatherService(client, historicalClient, repository);
    }

    @Bean
    public GetWindFieldUseCase getWindFieldUseCase(WeatherProviderClient client) {
        return new GetWindFieldService(client);
    }

    @Bean
    public GetDistinctCitiesUseCase getDistinctCitiesUseCase(WeatherDataRepository repository) {
        return new GetDistinctCitiesService(repository);
    }

    @Bean
    public Clock clock() {
        return Clock.systemUTC();
    }

    @Bean
    public GetCurrentWeatherByCoordsUseCase getCurrentWeatherByCoordsUseCase(
            WeatherProviderClient client, Clock clock) {
        return new GetCurrentWeatherByCoordsService(client, clock);
    }

    @Bean
    public GeocodeCityUseCase geocodeCityUseCase(WeatherProviderClient client, Clock clock) {
        return new GeocodeCityService(client, clock);
    }

    @Bean
    public ReverseGeocodeUseCase reverseGeocodeUseCase(WeatherProviderClient client, Clock clock) {
        return new ReverseGeocodeService(client, clock);
    }
}
