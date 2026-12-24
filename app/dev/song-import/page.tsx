import type { Metadata } from 'next'
import SongImportDevClient from './SongImportDevClient'

export const metadata: Metadata = { robots: { index: false } }

// Імпорт пісень (крок 5). Дані захищає RLS.
export default function SongImportDevPage() {
  return <SongImportDevClient />
}
