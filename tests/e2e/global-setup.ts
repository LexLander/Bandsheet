import { canProvisionTestAdmin, provisionTestAdmin } from './support/test-admin'

export default async function globalSetup() {
  if (!canProvisionTestAdmin()) {
    process.env.E2E_ADMIN_UNAVAILABLE =
      'NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must point to a real Supabase project'
    return
  }

  // Values set here are inherited by the worker processes.
  const { email, password } = await provisionTestAdmin()
  process.env.E2E_ADMIN_EMAIL = email
  process.env.E2E_ADMIN_PASSWORD = password
}
