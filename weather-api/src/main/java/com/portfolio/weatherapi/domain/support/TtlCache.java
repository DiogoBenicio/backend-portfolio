package com.portfolio.weatherapi.domain.support;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.Supplier;

/** Cache em memória com TTL e limite de tamanho (LRU). Thread-safe via synchronized. */
public final class TtlCache<K, V> {

    private record Entry<V>(V value, Instant expiresAt) {}

    private final Duration ttl;
    private final Clock clock;
    private final Map<K, Entry<V>> entries;

    public TtlCache(Duration ttl, int maxSize, Clock clock) {
        this.ttl = ttl;
        this.clock = clock;
        this.entries = new LinkedHashMap<>(16, 0.75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<K, Entry<V>> eldest) {
                return size() > maxSize;
            }
        };
    }

    public synchronized V getOrCompute(K key, Supplier<V> loader) {
        Instant now = clock.instant();
        Entry<V> cached = entries.get(key);
        if (cached != null && now.isBefore(cached.expiresAt())) {
            return cached.value();
        }
        entries.remove(key);
        V value = loader.get();
        entries.put(key, new Entry<>(value, clock.instant().plus(ttl)));
        return value;
    }
}
