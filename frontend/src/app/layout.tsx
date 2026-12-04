import type { Metadata } from 'next'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import './globals.css'
import { Providers } from './providers'
import { RateLimitModal } from '@/components/ui/ratelimitmodal'
import { NavigationProgress } from '@/components/ui/NavigationProgress'

export const metadata: Metadata = {
  title: 'Diogo Benício — Software Engineer | Full Stack · Node.js & TypeScript',
  description:
    'Portfólio técnico de Diogo Benício — Software Engineer Full Stack. APIs e microsserviços orientados a eventos com Node.js, TypeScript e mensageria AWS (SQS/SNS/EventBridge). SDD, TDD e Clean Architecture.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body className="font-sans antialiased">
        <Providers>
          {children}
          <RateLimitModal />
          <NavigationProgress />
        </Providers>
      </body>
    </html>
  )
}
