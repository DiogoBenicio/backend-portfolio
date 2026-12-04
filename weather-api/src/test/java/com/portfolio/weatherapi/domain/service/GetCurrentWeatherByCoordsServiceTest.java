package com.portfolio.weatherapi.domain.service;

import com.portfolio.weatherapi.domain.model.Weather;
import com.portfolio.weatherapi.domain.port.out.WeatherProviderClient;
import com.portfolio.weatherapi.domain.support.MutableClock;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Duration;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("GetCurrentWeatherByCoordsService")
class GetCurrentWeatherByCoordsServiceTest {

    private static final Duration TTL = Duration.ofMinutes(10);

    @Mock private WeatherProviderClient providerClient;

    private MutableClock clock;
    private GetCurrentWeatherByCoordsService service;

    private static Weather weather(String city) {
        return new Weather(city, "BR", -23.55, -46.63,
                22.0, 23.0, 70, 1015, 10.0, "S",
                "nublado", "04d", 3, 0.5, 0.0, 0.0, Instant.parse("2025-03-01T12:00:00Z"));
    }

    @BeforeEach
    void setUp() {
        clock = MutableClock.startingAt2025();
        service = new GetCurrentWeatherByCoordsService(providerClient, clock);
    }

    @Nested
    @DisplayName("delegação")
    class Delegation {

        @Test
        @DisplayName("P0: delega ao provedor com as coordenadas recebidas e devolve o clima")
        void shouldDelegateToProvider() {
            Weather expected = weather("São Paulo");
            when(providerClient.fetchCurrentWeatherByCoords(-23.55, -46.63)).thenReturn(expected);

            Weather result = service.execute(-23.55, -46.63);

            assertThat(result).isEqualTo(expected);
            verify(providerClient).fetchCurrentWeatherByCoords(-23.55, -46.63);
            verifyNoMoreInteractions(providerClient);
        }

        @Test
        @DisplayName("P1: ponto no oceano com nome vazio é devolvido sem alteração")
        void shouldReturnEmptyCityName() {
            Weather ocean = weather("");
            when(providerClient.fetchCurrentWeatherByCoords(0.0, -30.0)).thenReturn(ocean);

            Weather result = service.execute(0.0, -30.0);

            assertThat(result.city()).isEmpty();
            assertThat(result).isEqualTo(ocean);
        }
    }

    @Nested
    @DisplayName("cache de 10 minutos")
    class Caching {

        @Test
        @DisplayName("P0: cliques em -23.551,-46.633 e -23.554,-46.629 compartilham cache")
        void shouldShareCacheForNearbyCoordinates() {
            Weather expected = weather("São Paulo");
            when(providerClient.fetchCurrentWeatherByCoords(anyDouble(), anyDouble())).thenReturn(expected);

            Weather first = service.execute(-23.551, -46.633);
            Weather second = service.execute(-23.554, -46.629);

            assertThat(first).isEqualTo(expected);
            assertThat(second).isEqualTo(expected);
            verify(providerClient, times(1)).fetchCurrentWeatherByCoords(anyDouble(), anyDouble());
        }

        @Test
        @DisplayName("P1: coordenadas que arredondam para valores diferentes não compartilham cache")
        void shouldNotShareCacheAcrossRoundedCells() {
            when(providerClient.fetchCurrentWeatherByCoords(anyDouble(), anyDouble())).thenReturn(weather("X"));

            service.execute(-23.55, -46.63);
            service.execute(-23.57, -46.63);

            verify(providerClient, times(2)).fetchCurrentWeatherByCoords(anyDouble(), anyDouble());
        }

        @Test
        @DisplayName("P0: após 10 minutos chama o provedor de novo")
        void shouldRefetchAfterTtl() {
            when(providerClient.fetchCurrentWeatherByCoords(anyDouble(), anyDouble())).thenReturn(weather("X"));

            service.execute(-23.55, -46.63);
            clock.advance(TTL.minusSeconds(1));
            service.execute(-23.55, -46.63);
            verify(providerClient, times(1)).fetchCurrentWeatherByCoords(anyDouble(), anyDouble());

            clock.advance(Duration.ofSeconds(2));
            service.execute(-23.55, -46.63);
            verify(providerClient, times(2)).fetchCurrentWeatherByCoords(anyDouble(), anyDouble());
        }
    }

    @Nested
    @DisplayName("falha do provedor")
    class ProviderFailure {

        @Test
        @DisplayName("P0: exceção propaga e não é cacheada")
        void shouldPropagateAndNotCacheFailure() {
            Weather expected = weather("São Paulo");
            when(providerClient.fetchCurrentWeatherByCoords(-23.55, -46.63))
                    .thenThrow(new IllegalStateException("429"))
                    .thenReturn(expected);

            assertThatThrownBy(() -> service.execute(-23.55, -46.63))
                    .isInstanceOf(IllegalStateException.class)
                    .hasMessage("429");

            assertThat(service.execute(-23.55, -46.63)).isEqualTo(expected);
            verify(providerClient, times(2)).fetchCurrentWeatherByCoords(-23.55, -46.63);
        }
    }
}
