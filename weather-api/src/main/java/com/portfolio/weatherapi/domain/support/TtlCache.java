package com.portfolio.weatherapi.domain.support;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;

/** Cache em memória com TTL e limite de tamanho (LRU). Thread-safe; carga single-flight por chave, sem segurar a trava do mapa durante o loader. */
public final class TtlCache<K, V> {

    private record Entry<V>(V value, Instant expiresAt) {}

    private final Duration ttl;
    private final Clock clock;
    private final Map<K, Entry<V>> entries;
    private final Map<K, CompletableFuture<V>> inFlight = new ConcurrentHashMap<>();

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

    public V getOrCompute(K key, Supplier<V> loader) {
        V hit = lookup(key);
        if (hit != null) {
            return hit;
        }
        CompletableFuture<V> mine = new CompletableFuture<>();
        CompletableFuture<V> running = inFlight.putIfAbsent(key, mine);
        if (running != null) {
            return await(running);
        }
        try {
            // outra thread pode ter concluído a carga entre o lookup e o putIfAbsent
            V again = lookup(key);
            if (again != null) {
                mine.complete(again);
                return again;
            }
            V value = loader.get();
            synchronized (entries) {
                entries.put(key, new Entry<>(value, clock.instant().plus(ttl)));
            }
            mine.complete(value);
            return value;
        } catch (RuntimeException | Error e) {
            mine.completeExceptionally(e);
            throw e;
        } finally {
            inFlight.remove(key, mine);
        }
    }

    private V lookup(K key) {
        synchronized (entries) {
            Entry<V> cached = entries.get(key);
            if (cached == null) {
                return null;
            }
            if (clock.instant().isBefore(cached.expiresAt())) {
                return cached.value();
            }
            entries.remove(key);
            return null;
        }
    }

    private V await(CompletableFuture<V> running) {
        try {
            return running.join();
        } catch (CompletionException e) {
            Throwable cause = e.getCause();
            if (cause instanceof RuntimeException re) {
                throw re;
            }
            if (cause instanceof Error err) {
                throw err;
            }
            throw e;
        }
    }
}
