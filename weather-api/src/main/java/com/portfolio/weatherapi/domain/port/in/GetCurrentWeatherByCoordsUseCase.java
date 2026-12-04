package com.portfolio.weatherapi.domain.port.in;

import com.portfolio.weatherapi.domain.model.Weather;

public interface GetCurrentWeatherByCoordsUseCase {
    Weather execute(double latitude, double longitude);
}
