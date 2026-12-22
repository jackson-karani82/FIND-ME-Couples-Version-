-- Native Android migration for FIND ME Couples.
-- Source migration only: review and test on a Supabase development branch before applying to production.

alter table public.couples_challenges
  add column if not exists google_play_product_id text,
  add column if not exists google_play_purchase_token_hash text,
  add column if not exists cancelled_by_name text,
  add column if not exists cancelled_by_key_hash text;

create unique index if not exists couples_google_play_purchase_token_hash_uidx
  on public.couples_challenges (google_play_purchase_token_hash)
  where google_play_purchase_token_hash is not null;

create or replace function public.couples_create_native_challenge(
  p_hider_name text,
  p_finder_name text,
  p_hider_owner_key_hash text,
  p_hide_sequences jsonb
) returns public.couples_challenges
language plpgsql
security definer
set search_path = ''
as $$
declare v_row public.couples_challenges;
begin
  if p_hider_name is null or length(trim(p_hider_name)) < 1 or length(trim(p_hider_name)) > 60
     or p_finder_name is null or length(trim(p_finder_name)) < 1 or length(trim(p_finder_name)) > 60
     or p_hider_owner_key_hash is null or length(p_hider_owner_key_hash) <> 64
     or p_hide_sequences is null then
    raise exception using errcode='22023', message='Invalid challenge details';
  end if;

  if exists (
    select 1 from public.couples_challenges
    where status in ('awaiting_finder','active')
      and (hider_owner_key_hash=p_hider_owner_key_hash or finder_owner_key_hash=p_hider_owner_key_hash)
  ) then
    raise exception using errcode='P0003', message='Player already has an active game';
  end if;

  insert into public.couples_challenges(
    hider_name, finder_name, hider_owner_key_hash,
    amount_kes, hide_sequences, session_state
  )
  values(
    upper(trim(p_hider_name)), upper(trim(p_finder_name)), p_hider_owner_key_hash,
    20, p_hide_sequences,
    jsonb_build_object('created_from','native_android','spin_results','{}'::jsonb)
  )
  returning * into v_row;
  return v_row;
end;
$$;

create or replace function public.couples_record_google_play_payment(
  p_id uuid,
  p_hider_owner_key_hash text,
  p_product_id text,
  p_purchase_token_hash text
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_product_id is null or length(trim(p_product_id))=0
     or p_purchase_token_hash is null or length(p_purchase_token_hash)<>64 then
    raise exception using errcode='22023', message='Invalid Google Play purchase details';
  end if;

  update public.couples_challenges
  set payment_status='paid',
      payment_provider='google_play',
      payment_reference=p_purchase_token_hash,
      google_play_product_id=p_product_id,
      google_play_purchase_token_hash=p_purchase_token_hash,
      paid_at=now(),
      updated_at=now()
  where id=p_id
    and hider_owner_key_hash=p_hider_owner_key_hash
    and status='awaiting_finder'
    and payment_status='pending'
    and google_play_purchase_token_hash is null;
  return found;
end;
$$;

create or replace function public.couples_record_spin_result(
  p_id uuid,
  p_actor_key_hash text,
  p_wheel integer,
  p_result_index integer
) returns public.couples_challenges
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.couples_challenges;
  v_cycle integer;
  v_result text;
  v_loser_key text;
  v_spin jsonb;
begin
  select * into v_row
  from public.couples_challenges
  where id=p_id and status='active'
  for update;

  if not found then raise exception using errcode='P0002', message='Game not found'; end if;
  if v_row.phase<>'cycle_outcome' then
    raise exception using errcode='22023', message='The surprise challenge is not ready';
  end if;

  v_cycle := coalesce((v_row.session_state->>'outcome_cycle')::integer, v_row.current_cycle);
  v_result := coalesce(v_row.session_state->>'outcome_result','');
  if v_result not in ('FOUND','NOT FOUND') then
    raise exception using errcode='22023', message='The cycle result is missing';
  end if;

  -- FOUND means the Hider lost; NOT FOUND means the Finder lost.
  if (v_cycle % 2)=1 then
    v_loser_key := case when v_result='FOUND' then v_row.hider_owner_key_hash else v_row.finder_owner_key_hash end;
  else
    v_loser_key := case when v_result='FOUND' then v_row.finder_owner_key_hash else v_row.hider_owner_key_hash end;
  end if;
  if v_loser_key is null or p_actor_key_hash<>v_loser_key then
    raise exception using errcode='42501', message='Only the player who lost can spin this surprise wheel';
  end if;

  if p_wheel=1 then
    if p_result_index<0 or p_result_index>=12 then raise exception using errcode='22023', message='Invalid Wheel 1 result'; end if;
    v_spin := coalesce(v_row.session_state->'spin_results'->v_cycle::text,'{}'::jsonb);
    if v_spin ? 'wheel_1' then raise exception using errcode='22023', message='Wheel 1 has already been recorded'; end if;
    v_spin := jsonb_set(v_spin,'{wheel_1}',to_jsonb(p_result_index),true);
  elsif p_wheel=2 then
    if p_result_index<0 or p_result_index>=23 then raise exception using errcode='22023', message='Invalid Wheel 2 result'; end if;
    v_spin := coalesce(v_row.session_state->'spin_results'->v_cycle::text,'{}'::jsonb);
    if not (v_spin ? 'wheel_1') then raise exception using errcode='22023', message='Spin Wheel 1 first'; end if;
    if v_spin ? 'wheel_2' then raise exception using errcode='22023', message='Wheel 2 has already been recorded'; end if;
    v_spin := jsonb_set(v_spin,'{wheel_2}',to_jsonb(p_result_index),true);
  else
    raise exception using errcode='22023', message='Invalid wheel number';
  end if;

  update public.couples_challenges
  set session_state=coalesce(session_state,'{}'::jsonb) || jsonb_build_object(
      'spin_results',
      coalesce(session_state->'spin_results','{}'::jsonb) || jsonb_build_object(v_cycle::text,v_spin)
    ),
    updated_at=now()
  where id=p_id
  returning * into v_row;
  return v_row;
end;
$$;

create or replace function public.couples_cancel_native_game(
  p_id uuid,
  p_actor_key_hash text,
  p_actor_name text
) returns public.couples_challenges
language plpgsql
security definer
set search_path = ''
as $$
declare v_row public.couples_challenges;
begin
  select * into v_row
  from public.couples_challenges
  where id=p_id
    and status in ('awaiting_finder','active')
    and (
      hider_owner_key_hash=p_actor_key_hash
      or finder_owner_key_hash=p_actor_key_hash
      or finder_access_key_hash=p_actor_key_hash
    )
  for update;

  if not found then raise exception using errcode='P0002', message='Game not found or access denied'; end if;

  update public.couples_challenges
  set status='forfeited',
      phase='forfeited',
      cancelled_by_name=upper(trim(p_actor_name)),
      cancelled_by_key_hash=p_actor_key_hash,
      session_state=coalesce(session_state,'{}'::jsonb)||jsonb_build_object(
        'cancelled_by_name',upper(trim(p_actor_name)),
        'cancelled_at',now()
      ),
      last_transition_at=now(),
      updated_at=now()
  where id=p_id
  returning * into v_row;
  return v_row;
end;
$$;

create or replace function public.couples_native_public_status(p_link_hash text)
returns table(id uuid, status text, payment_status text, hider_name text, finder_name text)
language sql
security definer
set search_path = ''
as $$
  select c.id,c.status,c.payment_status,c.hider_name,c.finder_name
  from public.couples_challenges c
  where c.challenge_token_hash=p_link_hash or c.share_code_hash=p_link_hash
  limit 1;
$$;

revoke all on function public.couples_create_native_challenge(text,text,text,jsonb) from public, anon, authenticated;
revoke all on function public.couples_native_public_status(text) from public, anon, authenticated;
revoke all on function public.couples_record_google_play_payment(uuid,text,text,text) from public, anon, authenticated;
revoke all on function public.couples_record_spin_result(uuid,text,integer,integer) from public, anon, authenticated;
revoke all on function public.couples_cancel_native_game(uuid,text,text) from public, anon, authenticated;
revoke all on function public.couples_set_owe_card(uuid,text,integer) from public, anon, authenticated;
revoke all on function public.couples_prepare_next_cycle(uuid,text,integer) from public, anon, authenticated;
revoke all on function public.couples_mark_payment(text,text) from public, anon, authenticated;
revoke all on function public.couples_payment_by_reference(text) from public, anon, authenticated;
revoke all on function public.couples_set_payment_reference(uuid,text,text) from public, anon, authenticated;

grant execute on function public.couples_create_native_challenge(text,text,text,jsonb) to service_role;
grant execute on function public.couples_native_public_status(text) to service_role;
grant execute on function public.couples_record_google_play_payment(uuid,text,text,text) to service_role;
grant execute on function public.couples_record_spin_result(uuid,text,integer,integer) to service_role;
grant execute on function public.couples_cancel_native_game(uuid,text,text) to service_role;
grant execute on function public.couples_set_owe_card(uuid,text,integer) to service_role;
grant execute on function public.couples_prepare_next_cycle(uuid,text,integer) to service_role;
grant execute on function public.couples_mark_payment(text,text) to service_role;
grant execute on function public.couples_payment_by_reference(text) to service_role;
grant execute on function public.couples_set_payment_reference(uuid,text,text) to service_role;

-- These lookup and link-management RPCs are called by the browser and native
-- Edge Functions using the service role. Do not expose their SECURITY DEFINER
-- entry points directly through the public Data API. The M-Pesa callback also
-- uses service_role for the legacy payment RPCs revoked above.
revoke all on function public.couples_get_challenge(uuid) from public, anon, authenticated;
revoke all on function public.couples_payment_challenge(uuid,text) from public, anon, authenticated;
revoke all on function public.couples_public_status(text) from public, anon, authenticated;
revoke all on function public.couples_set_link_hashes(uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.couples_get_challenge(uuid) to service_role;
grant execute on function public.couples_payment_challenge(uuid,text) to service_role;
grant execute on function public.couples_public_status(text) to service_role;
grant execute on function public.couples_set_link_hashes(uuid,text,text,text) to service_role;

-- Keep the final cycle in the outcome phase long enough for both players
-- to see the final I LOVE YOU LIKE wheel result before the game completes.
create or replace function public.couples_native_advance(
  p_challenge_id uuid,
  p_finder_access_key_hash text
) returns public.couples_challenges
language plpgsql
security definer
set search_path = ''
as $$
declare v_row public.couples_challenges;
begin
  select * into v_row
  from public.couples_challenges
  where id=p_challenge_id and status='active'
    and finder_access_key_hash=p_finder_access_key_hash
  for update;

  if not found then
    raise exception using errcode='P0002', message='Game not found or access denied';
  end if;
  if v_row.phase<>'resolving' then
    raise exception using errcode='22023', message='Round is not ready to advance';
  end if;

  if v_row.round_result<>'FOUND' and v_row.current_round<10 then
    update public.couples_challenges
    set current_round=current_round+1,
        phase='round_active',
        selected_door=null,
        round_result=null,
        round_started_at=now(),
        round_deadline_at=now()+interval '8 seconds',
        last_transition_at=now(),
        updated_at=now()
    where id=p_challenge_id returning * into v_row;
    return v_row;
  end if;

  update public.couples_challenges
  set phase='cycle_outcome',
      selected_door=null,
      round_result=null,
      round_started_at=null,
      round_deadline_at=null,
      session_state=coalesce(session_state,'{}'::jsonb)||jsonb_build_object(
        'outcome_cycle',v_row.current_cycle,
        'outcome_hider_name',case when v_row.current_cycle%2=1 then v_row.hider_name else v_row.finder_name end,
        'outcome_finder_name',case when v_row.current_cycle%2=1 then v_row.finder_name else v_row.hider_name end,
        'outcome_result',v_row.round_result
      ),
      last_transition_at=now(),
      updated_at=now()
  where id=p_challenge_id returning * into v_row;
  return v_row;
end;
$$;

create or replace function public.couples_native_start_next_cycle(
  p_challenge_id uuid,
  p_finder_access_key_hash text
) returns public.couples_challenges
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.couples_challenges;
  v_next_finder_hash text;
  v_cycle_spins jsonb;
begin
  select * into v_row
  from public.couples_challenges
  where id=p_challenge_id and status='active'
    and finder_access_key_hash=p_finder_access_key_hash
  for update;

  if not found then
    raise exception using errcode='P0002', message='Game not found or access denied';
  end if;
  if v_row.phase<>'cycle_outcome' then
    raise exception using errcode='22023', message='The next cycle is not ready';
  end if;

  v_cycle_spins := v_row.session_state->'spin_results'->v_row.current_cycle::text;
  if v_cycle_spins is null
     or not (v_cycle_spins ? 'wheel_1')
     or not (v_cycle_spins ? 'wheel_2') then
    raise exception using errcode='22023', message='Complete both surprise wheels before continuing';
  end if;

  if v_row.current_cycle>=6 then
    update public.couples_challenges
    set status='completed',
        phase='completed',
        last_transition_at=now(),
        updated_at=now()
    where id=p_challenge_id returning * into v_row;
    return v_row;
  end if;

  v_next_finder_hash := case
    when v_row.current_cycle % 2 = 1 then v_row.hider_owner_key_hash
    else v_row.finder_owner_key_hash
  end;
  if v_next_finder_hash is null then
    raise exception using errcode='22023', message='Next player identity is not available';
  end if;

  -- Pause the new cycle until the new Finder has completed their
  -- one-time Finder instructions. The 8-second round timer starts only
  -- when that player taps START GAME.
  update public.couples_challenges
  set phase='waiting_to_start',
      current_cycle=current_cycle+1,
      current_round=1,
      finder_access_key_hash=v_next_finder_hash,
      selected_door=null,
      round_result=null,
      round_started_at=null,
      round_deadline_at=null,
      last_transition_at=now(),
      updated_at=now()
  where id=p_challenge_id returning * into v_row;
  return v_row;
end;
$$;

revoke all on function public.couples_native_advance(uuid,text) from public, anon, authenticated;
revoke all on function public.couples_native_start_next_cycle(uuid,text) from public, anon, authenticated;
grant execute on function public.couples_native_advance(uuid,text) to service_role;
grant execute on function public.couples_native_start_next_cycle(uuid,text) to service_role;
