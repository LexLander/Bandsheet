import AdminSettingsClient from '@/components/admin/settings/AdminSettingsClient'
import { requireAdminActor } from '@/lib/admin/guards'
import { getSiteSettings } from '@/lib/db/settings'
import { createAdminClient } from '@/lib/supabase/admin'

export default async function AdminSettingsPage() {
  await requireAdminActor()
  const settings = await getSiteSettings(createAdminClient())

  return <AdminSettingsClient initialSettings={settings} />
}
