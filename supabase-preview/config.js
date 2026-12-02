/* UNITARY — Supabase client configuration (Supabase JS v2) */
(() => {
  "use strict";
  window.UNITARY_SUPABASE_READY = false;
  window.UNITARY_SUPABASE_ERROR = null;
  try {
    if (!window.supabase || typeof window.supabase.createClient !== "function") {
      throw new Error("Supabase SDK did not load.");
    }
    window.supabaseClient = window.supabase.createClient(
      "https://xyjpstrnyeiqhbajkxbs.supabase.co",
      "sb_publishable_ivrgL8JNJQSWOGZCnihbMw_qbcf2bKD",
      { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }
    );
    window.UNITARY_SUPABASE_READY = true;
  } catch (error) {
    window.UNITARY_SUPABASE_ERROR = error;
    console.error("Unitary Supabase initialization failed:", error);
  }
})();