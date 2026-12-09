// Class site gate: unlock with a shared password checked via SHA-256,
// or with Google via Supabase Auth.
// Only the hash is stored in the page — never the plaintext password.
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

  // SHA-256 of the shared class password (plaintext is not stored here).
  var PASS_HASH =
    '967bfea313154dfde026e22bda012ad3ca4a015949a17531db1f39c2688eb00f';
  var STORAGE_KEY = 'gamify.gate';

  // Public Supabase client config is loaded from the class-gate-config service.
  var CONFIG_API = 'https://class-gate-config.apps.grok.bot/api/supabase-config';
  var ALLOWED_EMAIL_DOMAIN = 'learning.gsis.edu.hk';
  // Set true to restore Google SSO. Password unlock stays available either way.
  var GOOGLE_SSO_ENABLED = false;
  var SUPABASE_CDN =
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.8/dist/umd/supabase.min.js';

  function toHex(buffer) {
    var bytes = new Uint8Array(buffer);
    var out = '';
    var i;
    for (i = 0; i < bytes.length; i += 1) {
      out += bytes[i].toString(16).padStart(2, '0');
    }
    return out;
  }

  function sha256Hex(text) {
    var subtle =
      (typeof crypto !== 'undefined' && crypto.subtle) ||
      (typeof require === 'function' && require('crypto').webcrypto && require('crypto').webcrypto.subtle);
    if (!subtle) {
      return Promise.reject(new Error('SHA-256 is not available in this browser.'));
    }
    var data = new TextEncoder().encode(String(text));
    return subtle.digest('SHA-256', data).then(toHex);
  }

  function readUnlock() {
    try {
      return typeof sessionStorage !== 'undefined'
        ? sessionStorage.getItem(STORAGE_KEY)
        : null;
    } catch (error) {
      return null;
    }
  }

  function writeUnlock(hash) {
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(STORAGE_KEY, hash);
      }
    } catch (error) {
      /* ignore quota / private mode */
    }
  }

  function isUnlocked() {
    return readUnlock() === PASS_HASH;
  }

  function checkPassword(password) {
    return sha256Hex(password).then(function (hash) {
      return hash === PASS_HASH;
    });
  }

  function unlock() {
    writeUnlock(PASS_HASH);
    document.documentElement.classList.remove('site-locked');
    var gate = document.getElementById('site-gate');
    if (gate) gate.remove();
  }

  function showError(form, message) {
    var note = form.querySelector('.site-gate-err');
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
    var deck = GOOGLE_SSO_ENABLED
      ? 'This lesson arcade is locked for class. Ask your teacher for the password, or sign in with a learning.gsis.edu.hk Google account.'
      : 'This lesson arcade is locked for class. Ask your teacher for the password.';
    var googleBlock = GOOGLE_SSO_ENABLED
      ? '<div class="site-gate-divider" aria-hidden="true"><span>or</span></div>' +
        '<button class="button site-gate-google" id="site-gate-google" type="button">Continue with Google</button>'
      : '';
    gate.innerHTML =
      '<form class="site-gate-card" id="site-gate-form" autocomplete="current-password">' +
      '<p class="kicker">Class access</p>' +
      '<h1 id="site-gate-title">Enter the password</h1>' +
      '<p class="site-gate-deck">' + deck + '</p>' +
      '<label class="site-gate-lab" for="site-gate-input">Password</label>' +
      '<input id="site-gate-input" class="site-gate-input" type="password" name="password" required autofocus autocomplete="current-password" spellcheck="false">' +
      '<p class="site-gate-err" hidden></p>' +
      '<button class="button" type="submit">Unlock</button>' +
      googleBlock +
      '</form>';
    document.body.appendChild(gate);

    var form = document.getElementById('site-gate-form');
    var input = document.getElementById('site-gate-input');
    var googleBtn = document.getElementById('site-gate-google');
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var value = input.value;
      form.querySelector('.site-gate-err').hidden = true;
      checkPassword(value).then(function (ok) {
        if (!ok) {
          showError(form, 'That password does not match.');
          input.select();
          return;
        }
        unlock();
      }).catch(function () {
        showError(form, 'Could not check the password in this browser.');
      });
    });
    if (googleBtn) {
      googleBtn.addEventListener('click', function () {
        form.querySelector('.site-gate-err').hidden = true;
        googleBtn.disabled = true;
        signInWithGoogle().catch(function (error) {
          showError(
            form,
            error && error.message === 'Supabase is not configured'
              ? 'Google sign-in is not configured yet.'
              : 'Google sign-in failed. Try again, or use the class password.'
          );
          googleBtn.disabled = false;
        });
      });
    }
    setTimeout(function () {
      input.focus();
    }, 0);
  }

  function boot() {
    if (typeof document === 'undefined') return;
    if (isUnlocked()) {
      document.documentElement.classList.remove('site-locked');
      return;
    }
    document.documentElement.classList.add('site-locked');

    function startGate() {
      buildGate();
    }

    function afterSessionCheck() {
      if (document.body) startGate();
      else document.addEventListener('DOMContentLoaded', startGate);
    }
    if (!GOOGLE_SSO_ENABLED) {
      afterSessionCheck();
      return;
    }
    unlockFromGoogleSession()
      .then(function (ok) {
        if (ok) return;
        afterSessionCheck();
      })
      .catch(afterSessionCheck);
  }

  return {
    GOOGLE_SSO_ENABLED: GOOGLE_SSO_ENABLED,
    PASS_HASH: PASS_HASH,
    STORAGE_KEY: STORAGE_KEY,
    sha256Hex: sha256Hex,
    checkPassword: checkPassword,
    isUnlocked: isUnlocked,
    unlock: unlock,
    boot: boot
  };
});
