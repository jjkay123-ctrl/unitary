/* UNITARY - FIREBASE CONFIGURATION
   Requires Firebase COMPAT SDK scripts to load before this file:
   firebase-app-compat.js, firebase-auth-compat.js,
   firebase-firestore-compat.js, firebase-storage-compat.js
*/

(() => {
  "use strict";

  const firebaseConfig = {
    apiKey: "AIzaSyCIQx3VOx3u8Fup2SiUeKtIcgXUxklxJx0",
    authDomain: "unitary-ce608.firebaseapp.com",
    projectId: "unitary-ce608",
    storageBucket: "unitary-ce608.firebasestorage.app",
    messagingSenderId: "146693574702",
    appId: "1:146693574702:web:546264da3f708474abcfbf",
    measurementId: "G-SXEQZRMTM6"
  };

  window.UNITARY_FIREBASE_READY = false;
  window.UNITARY_FIREBASE_ERROR = null;
  // GIPHY API keys are used by the browser for GIPHY Search API requests.
  // Add your Web API key below; do not use a private service credential here.
  window.UNITARY_GIPHY_API_KEY = "cOMJwYqNJXqGUdF5M6D0kZSXZ5E4eEfT";

  window.UNITARY_SUPABASE_READY = false;
  window.UNITARY_SUPABASE_ERROR = null;

  try {
    if (!window.firebase) {
      throw new Error("Firebase SDK scripts were not loaded before config.js.");
    }

    if (!firebase.apps.length) {
      firebase.initializeApp(firebaseConfig);
    }

    window.auth = firebase.auth();
    window.db = firebase.firestore();
    window.storage = firebase.storage();
    window.UNITARY_FIREBASE_READY = true;

    try {
      if (!window.supabase || typeof window.supabase.createClient !== "function") {
        throw new Error("Supabase JavaScript SDK was not loaded before config.js.");
      }

      window.supabaseClient = window.supabase.createClient(
        "https://xyjpstrnyeiqhbajkxbs.supabase.co",
        "sb_publishable_ivrgL8JNJQSWOGZCnihbMw_qbcf2bKD",
        {
          accessToken: async () => {
            const currentUser = window.auth.currentUser;
            return currentUser ? await currentUser.getIdToken(false) : null;
          }
        }
      );
      window.UNITARY_SUPABASE_READY = true;
    } catch (supabaseError) {
      window.UNITARY_SUPABASE_ERROR = supabaseError;
      console.error("Unitary Supabase initialization failed:", supabaseError);
    }

    window.UNITARY_AUTH_PERSISTENCE =
      window.auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL)
        .catch(error => {
          console.error("Unitary auth persistence error:", error);
          throw error;
        });

  } catch (error) {
    window.UNITARY_FIREBASE_ERROR = error;
    window.UNITARY_SUPABASE_ERROR = error;
    console.error("Unitary Firebase/Supabase initialization failed:", error);
  }
})();
