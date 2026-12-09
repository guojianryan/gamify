// Class site gate: unlock with Google via Supabase Auth for school accounts.
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.GamifyGate = api;
    api.boot();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STORAGE_KEY = 'gamify.gate';
  var CONFIG_API = 'https://class-gate-config.apps.grok.bot/api/supabase-config';
  var ALLOWED_EMAIL_DOMAIN = 'learning.gsis.edu.hk';
  var SUPABASE_CDN =
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.8/dist/umd/supabase.min.js';

  function writeUnlock() {
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(STORAGE_KEY, 'google');
      }
    } catch (error) {
      /* ignore quota / private mode */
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
    return fetchSupabaseConfig().then(function (cfg) {
      return loadSupabase().then(function (sb) {
        return sb.createClient(cfg.url, cfg.anonKey);
      });
    });
  }

  function isAllowedGoogleEmail(email) {
    if (!email || typeof email !== 'string') return false;
    var at = email.lastIndexOf('@');
    if (at < 0) return false;
    return email.slice(at + 1).toLowerCase() === ALLOWED_EMAIL_DOMAIN;
  }

  function unlockFromGoogleSession() {
    return getSupabaseClient().then(function (client) {
      return client.auth.getSession().then(function (result) {
        var session = result.data && result.data.session;
        if (!session) return false;
        var email = (session.user && session.user.email) || '';
        if (!isAllowedGoogleEmail(email)) {
          return client.auth.signOut().then(function () {
            try {
              if (typeof sessionStorage !== 'undefined') {
                sessionStorage.removeItem(STORAGE_KEY);
              }
            } catch (error) {
              /* ignore */
            }
            return false;
          });
        }
        unlock();
        return true;
      });
    });
  }

  function signInWithGoogle() {
    return getSupabaseClient().then(function (client) {
      return client.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
          queryParams: { hd: ALLOWED_EMAIL_DOMAIN }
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
    googleBtn.addEventListener('click', function () {
      card.querySelector('.site-gate-err').hidden = true;
      googleBtn.disabled = true;
      signInWithGoogle().catch(function (error) {
        showError(
          card,
          error && error.message === 'Supabase is not configured'
            ? 'Google sign-in is not configured yet.'
            : 'Google sign-in failed. Try again.'
        );
        googleBtn.disabled = false;
      });
    });
  }

  function boot() {
    if (typeof document === 'undefined') return;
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
    STORAGE_KEY: STORAGE_KEY,
    ALLOWED_EMAIL_DOMAIN: ALLOWED_EMAIL_DOMAIN,
    isAllowedGoogleEmail: isAllowedGoogleEmail,
    unlock: unlock,
    boot: boot
  };
});
