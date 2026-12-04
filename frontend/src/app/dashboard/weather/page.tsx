'use client'

import React, { useState, useEffect } from 'react'
import { CitySearch } from '@/components/weather/CitySearch'
import { CurrentWeatherCard } from '@/components/weather/CurrentWeatherCard'
import { TemperatureChart } from '@/components/weather/TemperatureChart'
import { HumidityChart } from '@/components/weather/HumidityChart'
import { ForecastCard } from '@/components/weather/ForecastCard'
import { SensorChart } from '@/components/weather/SensorChart'
import { DateRangePicker, type DateRange } from '@/components/weather/DateRangePicker'
import { CalendarHeatmap } from '@/components/weather/CalendarHeatmap'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { LoadingSpinner } from '@/components/ui/loadingspinner'
import { PageLoader } from '@/components/ui/PageLoader'
import { QueryError } from '@/components/ui/QueryError'
import { shouldShowError } from '@/lib/utils/queryState'
import { useCurrentWeather } from '@/hooks/useCurrentWeather'
import { useForecast } from '@/hooks/useForecast'
import { useWeatherSensors } from '@/hooks/useWeatherSensors'
import { PageContainer } from '@/components/layout/PageContainer'
import { OpenMeteoLogo } from '@/components/ui/OpenMeteoLogo'
import { OpenWeatherLogo } from '@/components/ui/OpenWeatherLogo'
import { ElasticLogo } from '@/components/ui/ElasticLogo'

function SourceBadge({ logo, label }: { logo: React.ReactNode; label: string }) {
  return (
    <div className="flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 dark:border-slate-700 dark:bg-slate-800/60">
      {logo}
      <span className="text-xs font-medium text-gray-500 dark:text-slate-400">{label}</span>
    </div>
  )
}

function todayMinus(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}

function toISOParam(dateStr: string, end = false): string {
  const d = new Date(end ? `${dateStr}T23:59:59` : `${dateStr}T00:00:00`)
  return d.toISOString()
}

export default function WeatherPage() {
  const [city, setCity] = useState('São Paulo')
  const [country, setCountry] = useState<string | undefined>('BR')

  const now = new Date()
  const [range, setRange] = useState<DateRange>({
    from: todayMinus(5),
    to: todayMinus(1),
  })
  const [appliedRange, setAppliedRange] = useState<DateRange>({
    from: todayMinus(5),
    to: todayMinus(1),
  })

  const {
    data: current,
    isLoading: loadingCurrent,
    error: errorCurrent,
    refetch: refetchCurrent,
  } = useCurrentWeather(city, country)
  const {
    data: forecast,
    isLoading: loadingForecast,
    error: errorForecast,
    refetch: refetchForecast,
  } = useForecast(city, country)
  const {
    data: sensorData,
    isLoading: loadingSensors,
    error: errorSensors,
    refetch: refetchSensors,
  } = useWeatherSensors(
    city,
    appliedRange ? toISOParam(appliedRange.from) : '',
    appliedRange ? toISOParam(appliedRange.to, true) : ''
  )

  useEffect(() => {
    if (current) {
      try {
        localStorage.setItem(
          'selectedMapCity',
          JSON.stringify({
            name: current.city,
            country,
            lat: current.latitude,
            lng: current.longitude,
          })
        )
      } catch {
        // storage indisponível, ignorar
      }
    }
  }, [current, country])

  return (
    <PageContainer>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-slate-100">Painel de Clima</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
            Dados em tempo real via OpenWeather API · Histórico por sensor no Elasticsearch
          </p>
          <p className="mt-1 text-xs text-blue-500 dark:text-blue-400">
            💡 A cidade selecionada aqui será destacada automaticamente no Mapa de Clima.
          </p>
        </div>

        <CitySearch
          onSearch={(c, ct) => {
            setCity(c)
            setCountry(ct)
          }}
          defaultCity={city}
        />

        {loadingCurrent ? (
          <PageLoader label="Buscando dados do clima" />
        ) : shouldShowError(errorCurrent, current) ? (
          <QueryError
            error={errorCurrent}
            onRetry={() => void refetchCurrent()}
            message="Cidade não encontrada ou erro na API. Verifique o nome e tente novamente."
          />
        ) : current ? (
          <>
            <CurrentWeatherCard weather={current} />

            {/* ── Gráficos de previsão ─────────────────────────── */}
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle>Temperatura (°C)</CardTitle>
                    <SourceBadge logo={<OpenWeatherLogo size={28} />} label="OpenWeather" />
                  </div>
                </CardHeader>
                <CardContent>
                  {loadingForecast ? (
                    <LoadingSpinner size={20} />
                  ) : shouldShowError(errorForecast, forecast) ? (
                    <QueryError
                      error={errorForecast}
                      onRetry={() => void refetchForecast()}
                      message="Erro ao buscar previsão."
                    />
                  ) : forecast ? (
                    <TemperatureChart forecast={forecast.forecast} />
                  ) : null}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle>Umidade Relativa (%)</CardTitle>
                    <SourceBadge logo={<OpenWeatherLogo size={28} />} label="OpenWeather" />
                  </div>
                </CardHeader>
                <CardContent>
                  {loadingForecast ? (
                    <LoadingSpinner size={20} />
                  ) : shouldShowError(errorForecast, forecast) ? (
                    <QueryError
                      error={errorForecast}
                      onRetry={() => void refetchForecast()}
                      message="Erro ao buscar previsão."
                    />
                  ) : forecast ? (
                    <HumidityChart forecast={forecast.forecast} />
                  ) : null}
                </CardContent>
              </Card>
            </div>

            {/* ── Sensores históricos ──────────────────────────── */}
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex flex-col gap-1">
                    <CardTitle>Sensores — histórico</CardTitle>
                    <div className="flex items-center gap-3">
                      <SourceBadge logo={<OpenMeteoLogo size={32} />} label="Open-Meteo" />
                      <SourceBadge logo={<ElasticLogo size={24} />} label="Elasticsearch" />
                    </div>
                  </div>
                  <DateRangePicker
                    value={range}
                    onChange={(r) => {
                      setRange(r)
                      setAppliedRange(r)
                    }}
                  />
                </div>
              </CardHeader>
              <CardContent>
                {loadingSensors ? (
                  <LoadingSpinner size={20} label="Buscando dados do período..." />
                ) : shouldShowError(errorSensors, sensorData) ? (
                  <QueryError
                    error={errorSensors}
                    onRetry={() => void refetchSensors()}
                    message="Erro ao buscar dados dos sensores."
                  />
                ) : (
                  <SensorChart
                    data={sensorData?.data ?? []}
                    from={appliedRange.from}
                    to={appliedRange.to}
                  />
                )}
              </CardContent>
            </Card>

            {/* ── Previsão textual ─────────────────────────────── */}
            {forecast && (
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle>Previsão para os próximos dias</CardTitle>
                    <SourceBadge logo={<OpenWeatherLogo size={28} />} label="OpenWeather" />
                  </div>
                </CardHeader>
                <CardContent>
                  <ForecastCard forecast={forecast.forecast} />
                </CardContent>
              </Card>
            )}

            {/* ── Calendar Heatmap ─────────────────────────────── */}
            <Card>
              <CardHeader>
                <CardTitle>Disponibilidade de dados</CardTitle>
              </CardHeader>
              <CardContent>
                <CalendarHeatmap
                  city={city}
                  initialYear={now.getFullYear()}
                  initialMonth={now.getMonth() + 1}
                />
              </CardContent>
            </Card>
          </>
        ) : null}
      </div>
    </PageContainer>
  )
}
