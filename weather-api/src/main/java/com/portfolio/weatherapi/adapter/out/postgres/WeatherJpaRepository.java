package com.portfolio.weatherapi.adapter.out.postgres;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

public interface WeatherJpaRepository extends JpaRepository<WeatherEntity, String> {

    Page<WeatherEntity> findByCityIgnoreCaseAndTimestampGreaterThanEqualAndTimestampLessThan(
            String city, Instant from, Instant to, Pageable pageable);

    List<WeatherEntity> findTop500ByCityIgnoreCaseAndTimestampGreaterThanEqualAndTimestampLessThanOrderByTimestampAsc(
            String city, Instant from, Instant to);

    @Query(value = """
            SELECT DISTINCT TO_CHAR(timestamp AT TIME ZONE 'UTC', 'YYYY-MM-DD')
            FROM weather_data
            WHERE LOWER(city) = LOWER(:city)
              AND timestamp >= :from
              AND timestamp < :to
            ORDER BY 1
            """, nativeQuery = true)
    List<String> findDaysWithData(
            @Param("city") String city,
            @Param("from") Instant from,
            @Param("to") Instant to);

    /**
     * Upsert atômico e livre de race: ignora silenciosamente um slot (id) já existente.
     * Usa ON CONFLICT do PostgreSQL (produção e dev rodam PostgreSQL 15). Retorna 1 se inseriu, 0 se já existia.
     */
    @Transactional
    @Modifying
    @Query(value = """
            INSERT INTO weather_data (id, city, country, latitude, longitude, temperature, feels_like,
                humidity, pressure, wind_speed, wind_direction, description, icon, uv_index,
                rainfall, dew_point, radiation, timestamp)
            VALUES (:#{#e.id}, :#{#e.city}, :#{#e.country}, :#{#e.latitude}, :#{#e.longitude},
                :#{#e.temperature}, :#{#e.feelsLike}, :#{#e.humidity}, :#{#e.pressure},
                :#{#e.windSpeed}, :#{#e.windDirection}, :#{#e.description}, :#{#e.icon}, :#{#e.uvIndex},
                :#{#e.rainfall}, :#{#e.dewPoint}, :#{#e.radiation}, :#{#e.timestamp})
            ON CONFLICT DO NOTHING
            """, nativeQuery = true)
    int insertIfAbsent(@Param("e") WeatherEntity entity);

    @Query("SELECT DISTINCT w.city FROM WeatherEntity w ORDER BY w.city")
    List<String> findDistinctCities();
}
