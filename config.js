const SUPABASE_URL =
  "https://tmvxpmyjpmuvivlasmyj.supabase.co";

const SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable_DBj011__IJtzbRkSoA0i-Q_8Z2JqLuH";

const supabaseClient =
  window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    }
  );
