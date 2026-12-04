package com.portfolio.weatherapi.domain.service;

import com.portfolio.weatherapi.domain.model.GeoLocation;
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
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("ReverseGeocodeService")
class ReverseGeocodeServiceTest {

    private static final Duration TTL = Duration.ofHours(24);

    @Mock private WeatherProviderClient providerClient;

    private MutableClock clock;
    private ReverseGeocodeService service;

    private static GeoLocation uberlandia() {
        return new GeoLocation("Uberlandia", "Uberlândia", "BR", "Minas Gerais", -18.91, -48.27);
    }

    @BeforeEach
    void setUp() {
        clock = MutableClock.startingAt2025();
        service = new ReverseGeocodeService(providerClient, clock);
    }

    @Nested
    @DisplayName("delegação")
    class Delegation {

        @Test
        @DisplayName("P0: chama geocodeReverse com lat, lon e limite 1")
        void shouldDelegateWithLimit1() {
            when(providerClient.geocodeReverse(-18.91, -48.27, 1)).thenReturn(List.of(uberlandia()));

            List<GeoLocation> result = service.execute(-18.91, -48.27);

            assertThat(result).containsExactly(uberlandia());
            verify(providerClient).geocodeReverse(-18.91, -48.27, 1);
        }

        @Test
        @DisplayName("P0: oceano devolve lista vazia")
        void shouldReturnEmptyListForOcean() {
            when(providerClient.geocodeReverse(0.0, -30.0, 1)).thenReturn(List.of());

            assertThat(service.execute(0.0, -30.0)).isEmpty();
        }
    }

    @Nested
    @DisplayName("cache de 24 horas")
    class Caching {

        @Test
        @DisplayName("P0: coordenadas -23.551,-46.633 e -23.554,-46.629 compartilham cache")
        void shouldShareCacheForNearbyCoordinates() {
            when(providerClient.geocodeReverse(anyDouble(), anyDouble(), anyInt())).thenReturn(List.of(uberlandia()));

            List<GeoLocation> first = service.execute(-23.551, -46.633);
            List<GeoLocation> second = service.execute(-23.554, -46.629);

            assertThat(first).containsExactly(uberlandia());
            assertThat(second).containsExactly(uberlandia());
            verify(providerClient, times(1)).geocodeReverse(anyDouble(), anyDouble(), anyInt());
        }

        @Test
        @DisplayName("P1: lista vazia também é cacheada")
        void shouldCacheEmptyResult() {
            when(providerClient.geocodeReverse(anyDouble(), anyDouble(), anyInt())).thenReturn(List.of());

            service.execute(0.0, -30.0);
            List<GeoLocation> second = service.execute(0.0, -30.0);

            assertThat(second).isEmpty();
            verify(providerClient, times(1)).geocodeReverse(anyDouble(), anyDouble(), anyInt());
        }

        @Test
        @DisplayName("P1: células arredondadas diferentes não compartilham cache")
        void shouldNotShareCacheAcrossRoundedCells() {
            when(providerClient.geocodeReverse(anyDouble(), anyDouble(), anyInt())).thenReturn(List.of());

            service.execute(-23.55, -46.63);
            service.execute(-23.57, -46.63);

            verify(providerClient, times(2)).geocodeReverse(anyDouble(), anyDouble(), anyInt());
        }

        @Test
        @DisplayName("P0: após 24 horas chama o provedor de novo")
        void shouldRefetchAfterTtl() {
            when(providerClient.geocodeReverse(anyDouble(), anyDouble(), anyInt())).thenReturn(List.of());

            service.execute(-18.91, -48.27);
            clock.advance(TTL.minusMinutes(1));
            service.execute(-18.91, -48.27);
            verify(providerClient, times(1)).geocodeReverse(anyDouble(), anyDouble(), anyInt());

            clock.advance(Duration.ofMinutes(2));
            service.execute(-18.91, -48.27);
            verify(providerClient, times(2)).geocodeReverse(anyDouble(), anyDouble(), anyInt());
        }
    }

    @Nested
    @DisplayName("falha do provedor")
    class ProviderFailure {

        @Test
        @DisplayName("P0: exceção propaga e não é cacheada")
        void shouldPropagateAndNotCacheFailure() {
            when(providerClient.geocodeReverse(-18.91, -48.27, 1))
                    .thenThrow(new IllegalStateException("502"))
                    .thenReturn(List.of(uberlandia()));

            assertThatThrownBy(() -> service.execute(-18.91, -48.27))
                    .isInstanceOf(IllegalStateException.class)
                    .hasMessage("502");

            assertThat(service.execute(-18.91, -48.27)).containsExactly(uberlandia());
            verify(providerClient, times(2)).geocodeReverse(-18.91, -48.27, 1);
        }
    }
}
