package com.portfolio.weatherapi.domain.service;

import com.portfolio.weatherapi.domain.model.CityWindData;
import com.portfolio.weatherapi.domain.port.out.WeatherProviderClient;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@DisplayName("GetWindFieldService — concorrência do cache")
class GetWindFieldServiceConcurrencyTest {

    @Test
    @DisplayName("requisições simultâneas com cache frio disparam uma só busca e compartilham o resultado")
    void shouldFetchOnlyOnceUnderConcurrentColdCache() throws Exception {
        AtomicInteger fetches = new AtomicInteger();
        List<CityWindData> fetched = List.of();
        WeatherProviderClient client = mock(WeatherProviderClient.class);
        when(client.fetchWindFieldData(anyList())).thenAnswer(inv -> {
            fetches.incrementAndGet();
            sleep(300);
            return new ArrayList<>(fetched);
        });
        GetWindFieldService service = new GetWindFieldService(client);

        int threads = 8;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<List<CityWindData>>> futures = new ArrayList<>();
        for (int i = 0; i < threads; i++) {
            futures.add(pool.submit(() -> {
                start.await();
                return service.execute();
            }));
        }
        start.countDown();

        List<List<CityWindData>> results = new ArrayList<>();
        for (Future<List<CityWindData>> f : futures) results.add(f.get(5, TimeUnit.SECONDS));
        pool.shutdownNow();

        assertThat(fetches.get()).isEqualTo(1);
        assertThat(results).allSatisfy(r -> assertThat(r).isSameAs(results.get(0)));
    }

    private static void sleep(long ms) {
        try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }
}
