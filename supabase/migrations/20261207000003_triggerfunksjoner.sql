-- Triggerfunksjoner skal bare kjøres av triggere, aldri via /rest/v1/rpc.
-- (Postgres stopper slike kall uansett, men vi fjerner tilgangen så Supabase sin sikkerhetssjekk blir ren.)
revoke execute on function
  public.handle_new_auth_user(),
  public.handle_auth_user_sign_in(),
  public.assign_change_nr(),
  public.guard_change_update(),
  public.events_append_only(),
  public.guard_user_update(),
  public.log_project_event(),
  public.log_member_event(),
  public.guard_member_delete(),
  public.log_change_created()
from public, anon, authenticated;
