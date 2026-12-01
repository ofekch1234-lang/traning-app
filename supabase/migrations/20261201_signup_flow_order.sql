-- Signup order, switchable without an app update.
-- app_config 'signup': {"order": "pay_first" | "signin_first" | "ab", "ab_pay_first_pct": 0..100}
--   pay_first    = paywall before sign-in, for every device
--   signin_first = sign-in before the paywall, for every device
--   ab           = split by device: ab_pay_first_pct percent get pay_first (stable per device)
insert into app_config(key, value) values ('signup', '{"order":"pay_first","ab_pay_first_pct":50}'::jsonb)
on conflict (key) do nothing;

create or replace function public.signup_flow(p_did text)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare c jsonb; o text; pct int; b int;
begin
  select value into c from app_config where key = 'signup';
  o := coalesce(c->>'order', 'pay_first');
  if o = 'signin_first' then return jsonb_build_object('pay_first', false, 'order', o); end if;
  if o = 'ab' and p_did is not null and length(p_did) between 8 and 64 then
    pct := greatest(0, least(100, coalesce((c->>'ab_pay_first_pct')::int, 50)));
    b := (('x' || substr(md5(p_did), 1, 6))::bit(24)::int) % 100;
    return jsonb_build_object('pay_first', b < pct, 'order', o);
  end if;
  return jsonb_build_object('pay_first', true, 'order', o);
end $$;
revoke all on function public.signup_flow(text) from public;
grant execute on function public.signup_flow(text) to anon, authenticated;
