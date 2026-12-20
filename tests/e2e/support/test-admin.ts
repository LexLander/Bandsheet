import { randomBytes } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

export const DEFAULT_E2E_ADMIN_EMAIL = 'e2e-admin@bandsheet.test'

function hasRealValue(value: string | undefined, placeholder: string) {
  return Boolean(value && value.trim() && value.trim() !== placeholder)
}

export function canProvisionTestAdmin() {
  return (
    hasRealValue(process.env.NEXT_PUBLIC_SUPABASE_URL, 'https://test.supabase.co') &&
    hasRealValue(process.env.SUPABASE_SERVICE_ROLE_KEY, 'test-service-role-key')
  )
}

/**
 * Creates (or reuses) a dedicated E2E admin account and gives it a fresh random
 * password for this run only. No admin credentials need to live in CI secrets:
 * the service role key is enough.
 */
export async function provisionTestAdmin() {
  const email = (process.env.E2E_ADMIN_EMAIL || DEFAULT_E2E_ADMIN_EMAIL).trim().toLowerCase()
  const password = randomBytes(24).toString('base64url')

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  )

  const { data: existing, error: lookupError } = await supabase
    .from('profiles')
    .select('id')
    .eq('email', email)
    .maybeSingle()
  if (lookupError) throw new Error(`E2E admin lookup failed: ${lookupError.message}`)

  let userId = existing?.id as string | undefined

  if (userId) {
    const { error } = await supabase.auth.admin.updateUserById(userId, {
      password,
      email_confirm: true,
    })
    if (error) throw new Error(`E2E admin password reset failed: ${error.message}`)
  } else {
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name: 'E2E Admin' },
    })
    if (error || !data.user) throw new Error(`E2E admin creation failed: ${error?.message}`)
    userId = data.user.id
  }

  const { error: profileError } = await supabase.from('profiles').upsert(
    {
      id: userId,
      email,
      name: 'E2E Admin',
      platform_role: 'admin',
      is_blocked: false,
      is_blacklisted: false,
    },
    { onConflict: 'id' }
  )
  if (profileError) throw new Error(`E2E admin profile update failed: ${profileError.message}`)

  return { email, password }
}
