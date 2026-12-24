import type { Metadata } from 'next'
import SetlistsDevClient from './SetlistsDevClient'

export const metadata: Metadata = { robots: { index: false } }

// Сетлисти з бібліотеки (крок 8). Дані захищає RLS.
export default function SetlistsDevPage() {
  return <SetlistsDevClient />
}
