package com.portfolio.weatherapi.domain.port.in;

import com.portfolio.weatherapi.domain.model.GeoLocation;
import java.util.List;

public interface ReverseGeocodeUseCase {
    List<GeoLocation> execute(double latitude, double longitude);
}
