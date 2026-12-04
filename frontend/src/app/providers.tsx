'use client'

import { QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { ThemeProvider } from 'next-themes'
import { RateLimitProvider } from '@/context/RateLimitContext'
import { createQueryClient } from '@/lib/queryClient'

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(createQueryClient)

  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}>
      <QueryClientProvider client={queryClient}>
        <RateLimitProvider>{children}</RateLimitProvider>
      </QueryClientProvider>
    </ThemeProvider>
  )
}
