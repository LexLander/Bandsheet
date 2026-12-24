import type { Metadata } from 'next'
import SongViewDevClient from './SongViewDevClient'

export const metadata: Metadata = { robots: { index: false } }

// Демо-сторінка SongView (завдання 4). Дані захищає RLS.
export default function SongViewDevPage() {
  return <SongViewDevClient />
}
