// Class site gate: unlock with a shared password checked via SHA-256.
// Only the hash is stored in the page — never the plaintext password.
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

  // SHA-256 of the shared class password (plaintext is not stored here).
  var PASS_HASH =
    '967bfea313154dfde026e22bda012ad3ca4a015949a17531db1f39c2688eb00f';
  var STORAGE_KEY = 'gamify.gate';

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

  function buildGate() {
    if (document.getElementById('site-gate')) return;
    var gate = document.createElement('div');
    gate.id = 'site-gate';
    gate.className = 'site-gate';
    gate.setAttribute('role', 'dialog');
    gate.setAttribute('aria-modal', 'true');
    gate.setAttribute('aria-labelledby', 'site-gate-title');
    gate.innerHTML =
      '<form class="site-gate-card" id="site-gate-form" autocomplete="current-password">' +
      '<p class="kicker">Class access</p>' +
      '<h1 id="site-gate-title">Enter the password</h1>' +
      '<p class="site-gate-deck">This lesson arcade is locked for class. Ask your teacher for the password.</p>' +
      '<label class="site-gate-lab" for="site-gate-input">Password</label>' +
      '<input id="site-gate-input" class="site-gate-input" type="password" name="password" required autofocus autocomplete="current-password" spellcheck="false">' +
      '<p class="site-gate-err" hidden></p>' +
      '<button class="button" type="submit">Unlock</button>' +
      '</form>';
    document.body.appendChild(gate);

    var form = document.getElementById('site-gate-form');
    var input = document.getElementById('site-gate-input');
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
    function start() {
      buildGate();
    }
    if (document.body) start();
    else document.addEventListener('DOMContentLoaded', start);
  }

  return {
    PASS_HASH: PASS_HASH,
    STORAGE_KEY: STORAGE_KEY,
    sha256Hex: sha256Hex,
    checkPassword: checkPassword,
    isUnlocked: isUnlocked,
    unlock: unlock,
    boot: boot
  };
});
