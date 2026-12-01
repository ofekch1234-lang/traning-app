-- my_plan also returns the store subscription's period type (trial | intro | normal), so the app can say "first charge on …" during a free trial
do $$
declare d text := pg_get_functiondef('public.my_plan'::regproc);
begin
  if position('''store_period''' in d) = 0 then
    if position('''store'', ss.store,' in d) = 0 then raise exception 'my_plan: anchor not found'; end if;
    d := replace(d, '''store'', ss.store,', '''store'', ss.store, ''store_period'', ss.period_type,');
    execute d;
  end if;
end $$;
