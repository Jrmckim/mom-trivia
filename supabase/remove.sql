-- Removes everything Santhi Trivia added to the Supabase project. Run this after Christmas.
drop function if exists
  public.mt_now(), public.mt_role(text, text), public.mt_load(text, text),
  public.mt_save_prep(text, text, jsonb), public.mt_set_state(text, text, jsonb),
  public.mt_join(text, text, text, text), public.mt_answer(text, text, text, jsonb),
  public.mt_answers(text, text), public.mt_mom_pick(text, text, text, jsonb),
  public.mt_kick(text, text, text), public.mt_reset(text, text, boolean);
drop table if exists public.mt_answers, public.mt_players, public.mt_secrets, public.mt_games;
