begin;

-- Admin panel reads these as a signed-in admin; RLS policies already limit rows.
grant select on public.admin_audit_logs, public.admin_device_registry to authenticated;

commit;
