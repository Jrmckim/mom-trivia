// Where the game keeps its data.
//   backend 'local'    : everything lives in this browser (open several tabs to rehearse; no internet needed)
//   backend 'supabase' : the real thing, shared between the TV and everyone's phones
// Add ?backend=local to any link to force demo mode.

export const config = {
  backend: 'supabase',
  supabaseUrl: 'https://nbunogqxgickwhxvogau.supabase.co',
  supabaseKey: 'sb_publishable_N2GkuYv_1aZdR8tcdjuq9A_-QQ0hlqV', // public by design; the database rules do the protecting
  defaultGame: 'mom',
};
