import { createClient, getAuthUser } from '@/lib/supabase/server'
import LibraryClient from './LibraryClient'

// Пісні читаються з локальної копії. Дані захищає RLS.
export default async function LibraryPage() {
  const [supabase, user] = await Promise.all([createClient(), getAuthUser()])
  // Особистий вибір пісень зі старої бібліотеки не перенесено, тому він лишається окремо.
  const { data } = await supabase
    .from('library_items')
    .select('id')
    .eq('user_id', user!.id)
    .limit(1)
  return <LibraryClient hasOldLibrary={!!data?.length} />
}
