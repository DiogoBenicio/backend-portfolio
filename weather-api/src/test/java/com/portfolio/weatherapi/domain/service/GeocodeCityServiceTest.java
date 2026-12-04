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
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("GeocodeCityService")
class GeocodeCityServiceTest {

    private static final int PROVIDER_LIMIT = 6;
    private static final Duration TTL = Duration.ofHours(24);

    @Mock private WeatherProviderClient providerClient;

    private MutableClock clock;
    private GeocodeCityService service;

    private static GeoLocation geo(String name, String country, double lat, double lon) {
        return new GeoLocation(name, name, country, null, lat, lon);
    }

    @BeforeEach
    void setUp() {
        clock = MutableClock.startingAt2025();
        service = new GeocodeCityService(providerClient, clock);
    }

    @Nested
    @DisplayName("delegação")
    class Delegation {

        @Test
        @DisplayName("P0: chama geocodeDirect com o termo e limite 6 e devolve as cidades")
        void shouldDelegateWithLimit6() {
            GeoLocation uberlandia = geo("Uberlândia", "BR", -18.91, -48.27);
            when(providerClient.geocodeDirect("Uberl", PROVIDER_LIMIT)).thenReturn(List.of(uberlandia));

            List<GeoLocation> result = service.execute("Uberl");

            assertThat(result).containsExactly(uberlandia);
            verify(providerClient).geocodeDirect("Uberl", PROVIDER_LIMIT);
        }

        @Test
        @DisplayName("P0: provedor sem resultados devolve lista vazia")
        void shouldReturnEmptyList() {
            when(providerClient.geocodeDirect("Xyzzy", PROVIDER_LIMIT)).thenReturn(List.of());

            assertThat(service.execute("Xyzzy")).isEmpty();
        }
    }

    @Nested
    @DisplayName("deduplicação")
    class Deduplication {

        @Test
        @DisplayName("P0: duas 'São Paulo, BR' viram uma, mantendo a primeira ocorrência")
        void shouldKeepFirstOfDuplicates() {
            GeoLocation first = geo("São Paulo", "BR", -23.55, -46.63);
            GeoLocation second = geo("São Paulo", "BR", -23.00, -46.00);
            when(providerClient.geocodeDirect("São Paulo", PROVIDER_LIMIT)).thenReturn(List.of(first, second));

            List<GeoLocation> result = service.execute("São Paulo");

            assertThat(result).containsExactly(first);
        }

        @Test
        @DisplayName("P0: 'Sao Paulo' e 'São Paulo' no mesmo país viram uma")
        void shouldIgnoreAccentsWhenDeduplicating() {
            GeoLocation accented = geo("São Paulo", "BR", -23.55, -46.63);
            GeoLocation plain = geo("Sao Paulo", "BR", -23.00, -46.00);
            when(providerClient.geocodeDirect("sao", PROVIDER_LIMIT)).thenReturn(List.of(plain, accented));

            List<GeoLocation> result = service.execute("sao");

            assertThat(result).containsExactly(plain);
        }

        @Test
        @DisplayName("P1: diferença só de caixa e espaços nas pontas também deduplica")
        void shouldIgnoreCaseAndTrimWhenDeduplicating() {
            GeoLocation a = geo("RECIFE", "BR", -8.05, -34.9);
            GeoLocation b = geo(" recife ", "BR", -8.0, -34.8);
            when(providerClient.geocodeDirect("recife", PROVIDER_LIMIT)).thenReturn(List.of(a, b));

            assertThat(service.execute("recife")).containsExactly(a);
        }

        @Test
        @DisplayName("P0: mesma cidade em países diferentes continua com duas entradas")
        void shouldKeepSameNameInDifferentCountries() {
            GeoLocation br = geo("Santa Cruz", "BR", -5.8, -36.0);
            GeoLocation us = geo("Santa Cruz", "US", 36.97, -122.03);
            when(providerClient.geocodeDirect("Santa Cruz", PROVIDER_LIMIT)).thenReturn(List.of(br, us));

            assertThat(service.execute("Santa Cruz")).containsExactly(br, us);
        }
    }

    @Nested
    @DisplayName("cache de 24 horas")
    class Caching {

        @Test
        @DisplayName("P0: 'recife' e 'Recife ' compartilham cache")
        void shouldShareCacheForNormalizedTerm() {
            GeoLocation recife = geo("Recife", "BR", -8.05, -34.9);
            when(providerClient.geocodeDirect(anyString(), anyInt())).thenReturn(List.of(recife));

            List<GeoLocation> first = service.execute("recife");
            List<GeoLocation> second = service.execute("Recife ");

            assertThat(first).containsExactly(recife);
            assertThat(second).containsExactly(recife);
            verify(providerClient, times(1)).geocodeDirect(anyString(), anyInt());
        }

        @Test
        @DisplayName("P1: termo com e sem acento compartilham cache")
        void shouldShareCacheIgnoringAccents() {
            when(providerClient.geocodeDirect(anyString(), anyInt()))
                    .thenReturn(List.of(geo("São Paulo", "BR", -23.55, -46.63)));

            service.execute("São Paulo");
            service.execute("sao paulo");

            verify(providerClient, times(1)).geocodeDirect(anyString(), anyInt());
        }

        @Test
        @DisplayName("P1: termos diferentes não compartilham cache")
        void shouldNotShareCacheAcrossTerms() {
            when(providerClient.geocodeDirect(anyString(), anyInt())).thenReturn(List.of());

            service.execute("recife");
            service.execute("olinda");

            verify(providerClient, times(2)).geocodeDirect(anyString(), anyInt());
        }

        @Test
        @DisplayName("P0: após 24 horas chama o provedor de novo")
        void shouldRefetchAfterTtl() {
            when(providerClient.geocodeDirect(anyString(), anyInt())).thenReturn(List.of());

            service.execute("recife");
            clock.advance(TTL.minusMinutes(1));
            service.execute("recife");
            verify(providerClient, times(1)).geocodeDirect(anyString(), anyInt());

            clock.advance(Duration.ofMinutes(2));
            service.execute("recife");
            verify(providerClient, times(2)).geocodeDirect(anyString(), anyInt());
        }
    }

    @Nested
    @DisplayName("falha do provedor")
    class ProviderFailure {

        @Test
        @DisplayName("P0: exceção propaga e não é cacheada")
        void shouldPropagateAndNotCacheFailure() {
            GeoLocation recife = geo("Recife", "BR", -8.05, -34.9);
            when(providerClient.geocodeDirect("recife", PROVIDER_LIMIT))
                    .thenThrow(new IllegalStateException("429"))
                    .thenReturn(List.of(recife));

            assertThatThrownBy(() -> service.execute("recife"))
                    .isInstanceOf(IllegalStateException.class)
                    .hasMessage("429");

            assertThat(service.execute("recife")).containsExactly(recife);
            verify(providerClient, times(2)).geocodeDirect("recife", PROVIDER_LIMIT);
        }
    }
}
