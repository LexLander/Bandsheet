import type { Metadata } from 'next'
import SongCoreDevClient from './SongCoreDevClient'

export const metadata: Metadata = { robots: { index: false } }

// Технічна сторінка для ручної перевірки ядра (завдання 1Б). Дані захищає RLS.
export default function SongCoreDevPage() {
  return <SongCoreDevClient />
}
