'use client'

import { useEffect } from 'react'
import { RouteError } from '@/components/ui/RouteError'

export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])
  return <RouteError reset={reset} />
}
