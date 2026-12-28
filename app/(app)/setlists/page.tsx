import { fetchUserGroupsByMembership } from '@/lib/db/groups'
import { createClient, getAuthUser } from '@/lib/supabase/server'
import SetlistsClient from './SetlistsClient'

// Сетлисти читаються з локальної копії. Дані захищає RLS.
export default async function SetlistsPage() {
  const [supabase, user] = await Promise.all([createClient(), getAuthUser()])
  const groups = await fetchUserGroupsByMembership(supabase, user!.id)
  // Місце служіння та події без сетлиста не перенесено, тому старі події лишаються окремо.
  const { data } = await supabase
    .from('events')
    .select('id')
    .in(
      'group_id',
      groups.map((group) => group.id)
    )
    .limit(1)
  return <SetlistsClient hasOldEvents={!!data?.length} />
}
