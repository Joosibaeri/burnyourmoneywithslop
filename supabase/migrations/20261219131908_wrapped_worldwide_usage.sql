-- Compare a Wrapped subject to the public-statistics population for the same year.
-- The target may be private only when it is the authenticated caller; the
-- comparison cohort itself always consists exclusively of public profiles.
create function public.get_wrapped_worldwide_comparison(p_user_id uuid, p_year integer)
returns table (
  user_tokens text,
  worldwide_average_tokens text,
  worldwide_total_tokens text,
  public_users bigint,
  rank bigint,
  percentile numeric,
  has_public_usage boolean
) language plpgsql stable security invoker set search_path = '' as $$
declare
  v_year_start timestamptz;
  v_year_end timestamptz;
begin
  if p_user_id is null or p_year is null or p_year < 2000 or p_year > extract(year from now() at time zone 'UTC')::integer then
    raise exception 'Invalid Wrapped comparison year or user' using errcode = '22023';
  end if;

  if p_user_id <> (select auth.uid()) and not exists (
    select 1 from public.profiles p where p.id = p_user_id and p.stats_public
  ) then
    return;
  end if;

  if p_user_id = (select auth.uid()) and not exists (
    select 1 from public.profiles p where p.id = p_user_id
  ) then
    return;
  end if;

  if (select auth.uid()) is null and not exists (
    select 1 from public.profiles p where p.id = p_user_id and p.stats_public
  ) then
    return;
  end if;

  v_year_start := make_timestamptz(p_year, 1, 1, 0, 0, 0, 'UTC');
  v_year_end := make_timestamptz(p_year + 1, 1, 1, 0, 0, 0, 'UTC');

  return query
  with public_usage as (
    select s.user_id,
      sum(s.input_tokens::numeric + s.output_tokens::numeric + s.reasoning_tokens::numeric
        + s.cache_read_tokens::numeric + s.cache_write_tokens::numeric) as tokens
    from public.monthly_usage_summary s
    join public.profiles p on p.id = s.user_id and p.stats_public
    where s.month >= v_year_start and s.month < v_year_end
    group by s.user_id
  ), subject_usage as (
    select coalesce(sum(s.input_tokens::numeric + s.output_tokens::numeric + s.reasoning_tokens::numeric
        + s.cache_read_tokens::numeric + s.cache_write_tokens::numeric), 0) as tokens
    from public.monthly_usage_summary s
    where s.user_id = p_user_id and s.month >= v_year_start and s.month < v_year_end
  ), cohort as (
    select tokens, user_id from public_usage
    union all
    select tokens, null::uuid from subject_usage
      where not exists (select 1 from public_usage where public_usage.user_id = p_user_id)
  ), summary as (
    select (count(*) - case when exists (select 1 from public_usage where public_usage.user_id = p_user_id) then 0 else 1 end)::bigint as users,
      coalesce(sum(tokens) - case when exists (select 1 from public_usage where public_usage.user_id = p_user_id) then 0 else (select tokens from subject_usage) end, 0) as all_tokens,
      coalesce((sum(tokens) - case when exists (select 1 from public_usage where public_usage.user_id = p_user_id) then 0 else (select tokens from subject_usage) end) /
        nullif(count(*) - case when exists (select 1 from public_usage where public_usage.user_id = p_user_id) then 0 else 1 end, 0), 0) as average_tokens,
      count(*) filter (where tokens > (select tokens from subject_usage))::bigint + 1 as subject_rank,
      case when count(*) = 0 then 0::numeric
        else count(*) filter (where tokens <= (select tokens from subject_usage))::numeric * 100 / count(*)
      end as subject_percentile,
      exists (select 1 from public_usage where public_usage.user_id = p_user_id) as subject_is_public
    from cohort
  )
  select subject_usage.tokens::text,
    summary.average_tokens::numeric(30,0)::text,
    summary.all_tokens::text,
    summary.users,
    case when summary.users = 0 then 0::bigint else summary.subject_rank end,
    summary.subject_percentile,
    summary.subject_is_public
  from summary cross join subject_usage;
end;
$$;
revoke all on function public.get_wrapped_worldwide_comparison(uuid, integer) from public, anon, authenticated;
grant execute on function public.get_wrapped_worldwide_comparison(uuid, integer) to anon, authenticated;
comment on function public.get_wrapped_worldwide_comparison(uuid, integer) is
  'Wrapped comparison of a subject against annual usage from public-statistics users only. Private targets are returned only to their owner; no event, invoice, group, or identifying row data is exposed.';
revoke all on function public.get_wrapped_worldwide_comparison(uuid, integer) from service_role;
grant execute on function public.get_wrapped_worldwide_comparison(uuid, integer) to service_role;
