// Class site gate: unlock with Google via Supabase Auth for school accounts.
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.GamifyGate = api;
    api.boot();
  }
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  var STORAGE_KEY = 'gamify.gate';
  var DENY_KEY = 'gamify.gate.deny';
  var CONFIG_API = 'https://class-gate-config.apps.grok.bot/api/supabase-config';
  var ALLOWED_EMAIL_DOMAIN = 'learning.gsis.edu.hk';

  // Set true to restore Google SSO. Keep the rest of this file intact.
  var GOOGLE_SSO_ENABLED = false;
  var SUPABASE_CDN =
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.8/dist/umd/supabase.js';

  var clientPromise = null;

  function writeUnlock() {
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(STORAGE_KEY, 'google');
        sessionStorage.removeItem(DENY_KEY);
      }
    } catch (error) {
      /* ignore quota / private mode */
    }
  }

  function markDenied(message) {
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(DENY_KEY, message || '1');
      }
    } catch (error) {
      /* ignore */
    }
  }

  function readDenied() {
    try {
      return typeof sessionStorage !== 'undefined'
        ? sessionStorage.getItem(DENY_KEY)
        : null;
    } catch (error) {
      return null;
    }
  }

  function clearDenied() {
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem(DENY_KEY);
      }
    } catch (error) {
      /* ignore */
    }
  }

  function unlock() {
    writeUnlock();
    document.documentElement.classList.remove('site-locked');
    var gate = document.getElementById('site-gate');
    if (gate) gate.remove();
  }

  function showError(rootEl, message) {
    var note = rootEl.querySelector('.site-gate-err');
    if (!note) return;
    note.textContent = message;
    note.hidden = false;
  }

  function loadSupabase() {
    if (root.supabase && root.supabase.createClient) {
      return Promise.resolve(root.supabase);
    }
    return new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = SUPABASE_CDN;
      script.async = true;
      script.onload = function () {
        if (root.supabase && root.supabase.createClient) resolve(root.supabase);
        else reject(new Error('Supabase failed to load'));
      };
      script.onerror = function () {
        reject(new Error('Supabase failed to load'));
      };
      document.head.appendChild(script);
    });
  }

  function fetchSupabaseConfig() {
    return fetch(CONFIG_API, { credentials: 'omit' }).then(function (response) {
      if (!response.ok) throw new Error('Supabase is not configured');
      return response.json();
    }).then(function (data) {
      if (!data || !data.url || !data.anonKey) {
        throw new Error('Supabase is not configured');
      }
      return data;
    });
  }

  function getSupabaseClient() {
    if (clientPromise) return clientPromise;
    clientPromise = fetchSupabaseConfig().then(function (cfg) {
      return loadSupabase().then(function (sb) {
        return sb.createClient(cfg.url, cfg.anonKey, {
          auth: {
            detectSessionInUrl: true,
            persistSession: true,
            autoRefreshToken: true,
            flowType: 'pkce'
          }
        });
      });
    });
    return clientPromise;
  }

  function isAllowedGoogleEmail(email) {
    if (!email || typeof email !== 'string') return false;
    var at = email.lastIndexOf('@');
    if (at < 0) return false;
    return email.slice(at + 1).toLowerCase() === ALLOWED_EMAIL_DOMAIN;
  }

  function cleanAuthParams() {
    try {
      var url = new URL(window.location.href);
      var changed = false;
      ['code', 'state', 'error', 'error_description'].forEach(function (key) {
        if (url.searchParams.has(key)) {
          url.searchParams.delete(key);
          changed = true;
        }
      });
      if (window.location.hash && window.location.hash.indexOf('access_token') !== -1) {
        url.hash = '';
        changed = true;
      }
      if (changed) {
        window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
      }
    } catch (error) {
      /* ignore */
    }
  }

  function acceptSession(client, session) {
    if (!session) return Promise.resolve(false);
    var email = (session.user && session.user.email) || '';
    if (!isAllowedGoogleEmail(email)) {
      markDenied('Use a learning.gsis.edu.hk Google account.');
      return client.auth.signOut().then(function () {
        return false;
      });
    }
    clearDenied();
    cleanAuthParams();
    unlock();
    return Promise.resolve(true);
  }

  function unlockFromGoogleSession() {
    return getSupabaseClient().then(function (client) {
      var url = new URL(window.location.href);
      var prepare = Promise.resolve();
      if (url.searchParams.has('code')) {
        prepare = client.auth.exchangeCodeForSession(window.location.href).then(function (result) {
          if (result.error) throw result.error;
        });
      }
      return prepare.then(function () {
        return client.auth.getSession();
      }).then(function (result) {
        return acceptSession(client, result.data && result.data.session);
      });
    });
  }

  function signInWithGoogle() {
    return getSupabaseClient().then(function (client) {
      clearDenied();
      return client.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin + '/',
          queryParams: {
            hd: ALLOWED_EMAIL_DOMAIN,
            prompt: 'select_account'
          }
        }
      }).then(function (result) {
        if (result.error) throw result.error;
      });
    });
  }

  function buildGate() {
    if (document.getElementById('site-gate')) return;
    var gate = document.createElement('div');
    gate.id = 'site-gate';
    gate.className = 'site-gate';
    gate.setAttribute('role', 'dialog');
    gate.setAttribute('aria-modal', 'true');
    gate.setAttribute('aria-labelledby', 'site-gate-title');
    gate.innerHTML =
      '<div class="site-gate-card">' +
      '<p class="kicker">Class access</p>' +
      '<h1 id="site-gate-title">Sign in to continue</h1>' +
      '<p class="site-gate-deck">This lesson arcade is locked for class. Sign in with your learning.gsis.edu.hk Google account.</p>' +
      '<p class="site-gate-err" hidden></p>' +
      '<button class="button site-gate-google" id="site-gate-google" type="button">Continue with Google</button>' +
      '</div>';
    document.body.appendChild(gate);

    var card = gate.querySelector('.site-gate-card');
    var googleBtn = document.getElementById('site-gate-google');
    var denied = readDenied();
    if (denied && denied !== '1') {
      showError(card, denied);
    }

    googleBtn.addEventListener('click', function () {
      card.querySelector('.site-gate-err').hidden = true;
      googleBtn.disabled = true;
      signInWithGoogle().catch(function (error) {
        var message = 'Google sign-in failed. Try again.';
        if (error && error.message === 'Supabase is not configured') {
          message = 'Google sign-in is not configured yet.';
        } else if (error && error.message) {
          message = error.message;
        }
        showError(card, message);
        googleBtn.disabled = false;
      });
    });

    getSupabaseClient().then(function (client) {
      client.auth.onAuthStateChange(function (event, session) {
        if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') {
          acceptSession(client, session);
        }
      });
    }).catch(function () {
      /* gate stays visible */
    });
  }

  function boot() {
    if (typeof document === 'undefined') return;
    // Restore Google SSO by setting GOOGLE_SSO_ENABLED to true above.
    if (!GOOGLE_SSO_ENABLED) return;
    document.documentElement.classList.add('site-locked');

    function startGate() {
      buildGate();
    }

    unlockFromGoogleSession()
      .then(function (ok) {
        if (ok) return;
        if (document.body) startGate();
        else document.addEventListener('DOMContentLoaded', startGate);
      })
      .catch(function () {
        if (document.body) startGate();
        else document.addEventListener('DOMContentLoaded', startGate);
      });
  }

  return {
    GOOGLE_SSO_ENABLED: GOOGLE_SSO_ENABLED,
    STORAGE_KEY: STORAGE_KEY,
    ALLOWED_EMAIL_DOMAIN: ALLOWED_EMAIL_DOMAIN,
    isAllowedGoogleEmail: isAllowedGoogleEmail,
    unlock: unlock,
    boot: boot
  };
});
