package com.portfolio.weatherapi.domain.support;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("TtlCache")
class TtlCacheTest {

    private static final Duration TTL = Duration.ofMinutes(10);

    private MutableClock clock;
    private TtlCache<String, String> cache;
    private AtomicInteger loads;

    @BeforeEach
    void setUp() {
        clock = MutableClock.startingAt2025();
        cache = new TtlCache<>(TTL, 2, clock);
        loads = new AtomicInteger();
    }

    private String load(String key, String value) {
        return cache.getOrCompute(key, () -> {
            loads.incrementAndGet();
            return value;
        });
    }

    @Nested
    @DisplayName("hit")
    class Hit {

        @Test
        @DisplayName("segunda chamada com a mesma chave devolve o valor guardado sem chamar o loader")
        void shouldReturnCachedValue() {
            assertThat(load("a", "v1")).isEqualTo("v1");
            assertThat(load("a", "v2")).isEqualTo("v1");

            assertThat(loads.get()).isEqualTo(1);
        }

        @Test
        @DisplayName("chaves diferentes são carregadas separadamente")
        void shouldLoadDistinctKeysSeparately() {
            assertThat(load("a", "va")).isEqualTo("va");
            assertThat(load("b", "vb")).isEqualTo("vb");

            assertThat(loads.get()).isEqualTo(2);
        }
    }

    @Nested
    @DisplayName("expiração")
    class Expiration {

        @Test
        @DisplayName("antes do TTL ainda é hit")
        void shouldHitBeforeTtl() {
            load("a", "v1");
            clock.advance(TTL.minusSeconds(1));

            assertThat(load("a", "v2")).isEqualTo("v1");
            assertThat(loads.get()).isEqualTo(1);
        }

        @Test
        @DisplayName("depois do TTL chama o loader de novo e guarda o novo valor")
        void shouldReloadAfterTtl() {
            load("a", "v1");
            clock.advance(TTL.plusMillis(1));

            assertThat(load("a", "v2")).isEqualTo("v2");
            assertThat(load("a", "v3")).isEqualTo("v2");
            assertThat(loads.get()).isEqualTo(2);
        }
    }

    @Nested
    @DisplayName("limite de tamanho (LRU)")
    class Eviction {

        @Test
        @DisplayName("acima de maxSize descarta a entrada menos recentemente usada")
        void shouldEvictLeastRecentlyUsed() {
            load("a", "va");
            load("b", "vb");
            load("a", "outro");   // hit: 'a' passa a ser a mais recente
            load("c", "vc");      // excede 2 -> descarta 'b'

            assertThat(loads.get()).isEqualTo(3);
            assertThat(load("a", "novo-a")).isEqualTo("va");
            assertThat(load("c", "novo-c")).isEqualTo("vc");
            assertThat(loads.get()).isEqualTo(3);
            assertThat(load("b", "novo-b")).isEqualTo("novo-b");
            assertThat(loads.get()).isEqualTo(4);
        }

        @Test
        @DisplayName("sem inserir além do limite nada é descartado")
        void shouldKeepEntriesWithinLimit() {
            load("a", "va");
            load("b", "vb");

            assertThat(load("a", "x")).isEqualTo("va");
            assertThat(load("b", "x")).isEqualTo("vb");
            assertThat(loads.get()).isEqualTo(2);
        }
    }

    @Nested
    @DisplayName("falha do loader")
    class LoaderFailure {

        @Test
        @DisplayName("exceção propaga e o resultado não é guardado")
        void shouldPropagateAndNotCache() {
            assertThatThrownBy(() -> cache.getOrCompute("a", () -> {
                loads.incrementAndGet();
                throw new IllegalStateException("provedor fora");
            })).isInstanceOf(IllegalStateException.class).hasMessage("provedor fora");

            assertThat(load("a", "ok")).isEqualTo("ok");
            assertThat(loads.get()).isEqualTo(2);
            assertThat(load("a", "outro")).isEqualTo("ok");
            assertThat(loads.get()).isEqualTo(2);
        }
    }
}
