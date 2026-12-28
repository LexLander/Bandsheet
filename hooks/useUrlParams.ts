'use client'

import { usePathname, useSearchParams } from 'next/navigation'

type Changes = Record<string, string | null>

/**
 * Відкритий запис в адресі сторінки. Перехід не звертається до сервера, тому списки й картки
 * відкриваються і без мережі, а кнопка «назад» та посилання працюють як звичайно.
 */
export function useUrlParams() {
  const pathname = usePathname()
  const params = useSearchParams()

  function hrefOf(changes: Changes) {
    const next = new URLSearchParams()
    for (const [name, value] of Object.entries(changes)) if (value) next.set(name, value)
    const query = next.toString()
    return query ? `${pathname}?${query}` : pathname
  }

  function go(changes: Changes) {
    window.history.pushState(null, '', hrefOf(changes))
    window.scrollTo(0, 0)
  }

  /** Властивості посилання <a>; Ctrl/Cmd і середня кнопка відкривають нову вкладку. */
  const linkTo = (changes: Changes) => ({
    href: hrefOf(changes),
    onClick: (event: React.MouseEvent) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      go(changes)
    },
  })

  return { params, go, linkTo }
}
