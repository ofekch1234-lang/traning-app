-- Paywall "not now" button, controlled from the server (2026-12-03).
-- app_config 'signup':
--   skip: 'on' (default, everyone may skip) | 'off' (no skip) | 'ab' (skip_ab_pct % of devices may skip)
--   skip_ab_pct: share of devices that keep the skip button when skip = 'ab' (default 50)
-- The skip bucket uses a different slice of md5(did) than the pay-first bucket, so the two tests are independent.
-- Older app versions ignore the new 'skip' field.
create or replace function public.signup_flow(p_did text)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
as $function$
declare c jsonb; o text; pct int; b int; pf boolean; sk text; skip boolean;
begin
  select value into c from app_config where key = 'signup';
  o := coalesce(c->>'order', 'pay_first');
  pf := true;
  if o = 'signin_first' then pf := false;
  elsif o = 'ab' and p_did is not null and length(p_did) between 8 and 64 then
    pct := greatest(0, least(100, coalesce((c->>'ab_pay_first_pct')::int, 50)));
    b := (('x' || substr(md5(p_did), 1, 6))::bit(24)::int) % 100;
    pf := b < pct;
  end if;

  sk := coalesce(c->>'skip', 'on');
  skip := true;
  if sk = 'off' then skip := false;
  elsif sk = 'ab' and p_did is not null and length(p_did) between 8 and 64 then
    pct := greatest(0, least(100, coalesce((c->>'skip_ab_pct')::int, 50)));
    b := (('x' || substr(md5(p_did), 7, 6))::bit(24)::int) % 100;
    skip := b < pct;
  end if;

  return jsonb_build_object('pay_first', pf, 'order', o, 'skip', skip);
end $function$;

grant execute on function public.signup_flow(text) to anon, authenticated;

update app_config set value = value || '{"skip":"on","skip_ab_pct":50}'::jsonb where key = 'signup';
