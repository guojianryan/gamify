// Class site gate: unlock with a random class question checked via SHA-256,
// or with Google via Supabase Auth.
// Only answer hashes are stored — never plaintext answers.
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

  var SESSION_MARK = 'unlocked';
  var STORAGE_KEY = 'gamify.gate.v2';

  // Add more prompts later. Each hashes entry is SHA-256 of a lowercase answer.
  var QUESTIONS = [
    {
      prompt: 'What is the last name of an ICT teacher at our school?',
      hashes: [
        'e900bde6a34737d8bd9ebc065a1ac55a24b1015f62dbc024f17d1431e5b72a1b',
        '668bc8694fd66c37416b5875cb58aac9f1f9563ee32b6099a81d3c41f8773802'
      ]
    },
    {
      prompt: 'What is the short name of our school?',
      hashes: [
        'a5b15f661af9251f213fdebaeb2022cd7a9670c8dc252624672651d7bb7a07f6'
      ]
    },
    {
      prompt: 'Which road is our school on?',
      hashes: [
        'a942c846892e4ee67f9d1222dae8bf6af9c701f2e3f553ab0079097e67958b8b'
      ]
    },
    {
      prompt: 'What is the room number of an ICT room at our school?',
      hashes: [
        '02d0654cd380a426b7fd7eb116acce0078ac23240fb09076cf67024cbc12c50d',
        '3840d44de8bbe09b42998250608525028d4d74314d1260ae64c0701f36612bf6'
      ]
    },
    {
      prompt: 'Which supermarket is next to our school?',
      hashes: [
        '635c76f25c7707bcf75564d22db9f8a46f528a48db6f27774a552ab93e33ce2d'
      ]
    },
    {
      prompt: "What is the name of our school's Christmas event?",
      hashes: [
        '131a0b6c32e4f927894683e6a932b0e11bd26a4e23e20cb59d744734418f95d2'
      ]
    },
    {
      prompt: 'Which city is our school in?',
      hashes: [
        '21bd3229a131a2cc251bf2dde8a900bd318d92c7aad7d33e72e54f581c306e86'
      ]
    },
    {
      prompt: 'What is the name of the building where the library is?',
      hashes: [
        'a4888af4e46c129c695ee32775a8c233f113c82e7cd4e6fd3cbb1fda5659f36a'
      ]
    },
    {
      prompt: 'What is the name of the building where the science labs are?',
      hashes: [
        '8c6fb1e9e37a1aea1d308c785192e1a17d71cef08c7f50a68d2e0ab292b2e7f4'
      ]
    },
    {
      prompt: 'What is the Lower building rooftop called?',
      hashes: [
        'f85f173dd2cbbca532d36e42de953e62a6423ce6ed293e84e9c2969e3ccaa9a3',
        '083c36e825678969d7b639a53e224cc44bb4560f6ade8ca5679215887961b5fe'
      ]
    },
    {
      prompt: 'What language must all students learn at our school?',
      hashes: [
        '28561c6b68fca875e23c3e7832ec04e9de88fc97ca07420b7855fc4abd9438c9'
      ]
    }
  ];

  // Public Supabase client config is loaded from the class-gate-config service.
  var CONFIG_API = 'https://class-gate-config.apps.grok.bot/api/supabase-config';
  var ALLOWED_EMAIL_DOMAIN = 'learning.gsis.edu.hk';
  // Set true to restore Google SSO. Question unlock stays available either way.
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

  function normalizeAnswer(text) {
    return String(text || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');
  }

  function pickQuestion() {
    var index = Math.floor(Math.random() * QUESTIONS.length);
    return QUESTIONS[index] || QUESTIONS[0];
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

  function writeUnlock() {
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(STORAGE_KEY, SESSION_MARK);
      }
    } catch (error) {
      /* ignore quota / private mode */
    }
  }

  function isUnlocked() {
    return readUnlock() === SESSION_MARK;
  }

  function checkAnswer(question, answer) {
    var entered = normalizeAnswer(answer);
    if (!entered || !question || !question.hashes) {
      return Promise.resolve(false);
    }
    return sha256Hex(entered).then(function (hash) {
      return question.hashes.indexOf(hash) !== -1;
    });
  }

  function unlock() {
    writeUnlock();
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
    var question = pickQuestion();
    var gate = document.createElement('div');
    gate.id = 'site-gate';
    gate.className = 'site-gate';
    gate.setAttribute('role', 'dialog');
    gate.setAttribute('aria-modal', 'true');
    gate.setAttribute('aria-labelledby', 'site-gate-title');
    var deck = GOOGLE_SSO_ENABLED
      ? 'This lesson arcade is locked for class. Answer one class question, or sign in with a learning.gsis.edu.hk Google account.'
      : 'This lesson arcade is locked for class. Answer one class question to continue.';
    var googleBlock = GOOGLE_SSO_ENABLED
      ? '<div class="site-gate-divider" aria-hidden="true"><span>or</span></div>' +
        '<button class="button site-gate-google" id="site-gate-google" type="button">Continue with Google</button>'
      : '';
    gate.innerHTML =
      '<form class="site-gate-card" id="site-gate-form" autocomplete="off">' +
      '<p class="kicker">Class access</p>' +
      '<h1 id="site-gate-title">Class check</h1>' +
      '<p class="site-gate-deck">' + deck + '</p>' +
      '<label class="site-gate-lab" for="site-gate-input">' + question.prompt + '</label>' +
      '<input id="site-gate-input" class="site-gate-input" type="text" name="answer" required autofocus autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false">' +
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
      checkAnswer(question, value).then(function (ok) {
        if (!ok) {
          showError(form, 'That answer does not match.');
          input.value = '';
          input.focus();
          return;
        }
        unlock();
      }).catch(function () {
        showError(form, 'Could not check the answer in this browser.');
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
              : 'Google sign-in failed. Try again, or answer the class question.'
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
    QUESTIONS: QUESTIONS,
    SESSION_MARK: SESSION_MARK,
    STORAGE_KEY: STORAGE_KEY,
    sha256Hex: sha256Hex,
    normalizeAnswer: normalizeAnswer,
    checkAnswer: checkAnswer,
    isUnlocked: isUnlocked,
    unlock: unlock,
    boot: boot
  };
});
