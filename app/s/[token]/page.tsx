import type { Metadata, Viewport } from 'next'
import SharedSetlistClient from './SharedSetlistClient'

// Адреса сторінки і є доступом, тому вона не має потрапити в пошук чи до інших сайтів.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}
export const viewport: Viewport = { themeColor: '#000000' }

/** Перегляд сетлиста за QR-кодом, без входу. */
export default async function SharedSetlistPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  return <SharedSetlistClient token={(await params).token} />
}
