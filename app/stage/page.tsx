import type { Metadata, Viewport } from 'next'
import StageClient from './StageClient'

export const metadata: Metadata = { robots: { index: false } }
export const viewport: Viewport = { themeColor: '#000000' }

// Сценічний екран (крок 9). Дані беруться з локальної копії, тому працює без мережі.
export default function StagePage() {
  return <StageClient />
}
