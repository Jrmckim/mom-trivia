// Real backend. Phones can read the public game row and the player list; everything else
// (Mom's answers, everyone's guesses) goes through key-checked database functions.
// See supabase/schema.sql.

export function createSupabaseStore(cfg) {
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  let offset = 0; // server clock minus this device's clock, so every countdown agrees

  async function rpc(fn, args) {
    const { data, error } = await sb.rpc(fn, args);
    if (error) throw new Error(error.message);
    return data;
  }

  async function syncClock() {
    try {
      const t0 = Date.now();
      const server = Number(await rpc('mt_now'));
      const t1 = Date.now();
      offset = server - (t0 + t1) / 2;
    } catch {
      /* keep the last offset */
    }
  }

  async function fetchGame(code) {
    const { data, error } = await sb.from('mt_games').select('code,state,updated').eq('code', code).maybeSingle();
    if (error) throw new Error(error.message);
    return data;
  }

  async function fetchPlayers(code) {
    const { data, error } = await sb.from('mt_players').select('id,name,emoji,joined').eq('game', code).order('joined');
    if (error) throw new Error(error.message);
    return data || [];
  }

  return {
    now: () => Date.now() + offset,
    async init() {
      await syncClock();
      setInterval(syncClock, 60000);
    },
    getGame: fetchGame,

    // Live updates when they arrive, plus a steady poll so a dropped socket or a phone
    // waking from sleep never leaves anyone stuck on an old screen.
    watch(code, cb) {
      let dead = false;
      let running = false;
      let again = false;
      const pull = async () => {
        if (dead) return;
        if (running) {
          again = true;
          return;
        }
        running = true;
        try {
          const [game, players] = await Promise.all([fetchGame(code), fetchPlayers(code)]);
          if (!dead) cb({ game, players });
        } catch {
          /* offline for a moment: the next poll retries */
        }
        running = false;
        if (again) {
          again = false;
          pull();
        }
      };
      const channel = sb
        .channel('mt-' + code)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'mt_games', filter: 'code=eq.' + code }, pull)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'mt_players', filter: 'game=eq.' + code }, pull)
        .subscribe();
      const timer = setInterval(pull, 2000);
      const wake = () => document.visibilityState === 'visible' && pull();
      document.addEventListener('visibilitychange', wake);
      pull();
      return () => {
        dead = true;
        clearInterval(timer);
        document.removeEventListener('visibilitychange', wake);
        sb.removeChannel(channel);
      };
    },

    load: (code, key) => rpc('mt_load', { p_code: code, p_key: key }),
    savePrep: (code, key, prep) => rpc('mt_save_prep', { p_code: code, p_key: key, p_prep: prep }),
    setState: (code, key, state) => rpc('mt_set_state', { p_code: code, p_key: key, p_state: state }),
    join: (code, player) => rpc('mt_join', { p_code: code, p_id: player.id, p_name: player.name, p_emoji: player.emoji, p_photo: player.photo || null }),
    // Selfies, fetched only when a screen meets a face it has not seen yet.
    async photos(code) {
      const { data, error } = await sb.from('mt_players').select('emoji,photo').eq('game', code).not('photo', 'is', null);
      if (error) throw new Error(error.message);
      return data || [];
    },
    answer: (code, qid, pid, value) => rpc('mt_answer', { p_code: code, p_qid: qid, p_pid: pid, p_value: value }),
    answers: async (code, key) => (await rpc('mt_answers', { p_code: code, p_key: key })) || [],
    momPick: (code, key, qid, value) => rpc('mt_mom_pick', { p_code: code, p_key: key, p_qid: qid, p_value: value }),
    kick: (code, key, pid) => rpc('mt_kick', { p_code: code, p_key: key, p_pid: pid }),
    reset: (code, key, wipePrep) => rpc('mt_reset', { p_code: code, p_key: key, p_wipe_prep: !!wipePrep }),
  };
}
