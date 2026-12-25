/**
 * VibeRuntime — Monorepo & Standalone Ortam Adaptörü (v1.2.0)
 *
 * Tek kaynaklı (Single Source of Truth) mikro uygulamaların hem VibeCodedApps monoreposunda
 * (Supabase OAuth + PostgreSQL /api/user-data) hem de tamamen bağımsız GitHub Pages / lokal
 * standalone sürümlerinde (sıfır-backend, sıfır-login, yalnızca localStorage) çalışmasını sağlar.
 */
(function (global) {
  'use strict';

  function detectStandalone() {
    if (global.__VIBE_STANDALONE__ === true) return true;
    if (global.__VIBE_STANDALONE__ === false) return false;
    try {
      var host = (global.location && global.location.hostname) || '';
      var proto = (global.location && global.location.protocol) || '';
      if (proto === 'file:' || host.endsWith('.github.io')) return true;
    } catch (_) {}
    return false;
  }

  var isStandalone = detectStandalone();

  // Standalone & Monorepo ortak <wa-icon> Custom Element desteği (Font Awesome CDN bağımlılığı olmadan inline SVG)
  try {
    if (typeof customElements !== 'undefined' && !customElements.get('wa-icon')) {
      customElements.define('wa-icon', class extends HTMLElement {
        connectedCallback() {
          var name = (this.getAttribute('name') || '').trim();
          this.style.display = 'inline-flex';
          this.style.alignItems = 'center';
          this.style.justifyContent = 'center';
          this.style.lineHeight = '1';
          if (!this.firstChild && name && /^[a-z0-9-]+$/i.test(name)) {
            var ns = 'http://www.w3.org/2000/svg';
            var svg = document.createElementNS(ns, 'svg');
            svg.setAttribute('viewBox', '0 0 24 24');
            svg.setAttribute('fill', 'none');
            svg.setAttribute('stroke', 'currentColor');
            svg.setAttribute('stroke-width', '2');
            svg.setAttribute('stroke-linecap', 'round');
            svg.setAttribute('stroke-linejoin', 'round');
            svg.setAttribute('width', '16');
            svg.setAttribute('height', '16');
            svg.setAttribute('aria-hidden', 'true');
            var circle = document.createElementNS(ns, 'circle');
            circle.setAttribute('cx', '12');
            circle.setAttribute('cy', '12');
            circle.setAttribute('r', '9');
            svg.appendChild(circle);
            this.appendChild(svg);
          }
        }
      });
    }
  } catch (_) {}

  // Global Toast & Clipboard yardımcıları (Standalone modda core.js yüklü olmadığında devreye girer)
  function showToastFallback(msg, duration) {
    var ms = typeof duration === 'number' ? duration : 3200;
    if (typeof document === 'undefined') return;
    var toast = document.getElementById('global-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'global-toast';
      toast.className = 'fixed bottom-6 right-6 py-2.5 px-4 rounded-xl bg-mistral-orange text-white font-bold text-xs shadow-lg transition-all duration-300 z-50 opacity-0 pointer-events-none translate-y-2';
      document.body.appendChild(toast);
    }
    toast.textContent = String(msg == null ? '' : msg);
    toast.classList.remove('opacity-0', 'pointer-events-none', 'translate-y-2');
    toast.classList.add('opacity-100', 'translate-y-0');

    if (global.__vibeToastTimer) clearTimeout(global.__vibeToastTimer);
    global.__vibeToastTimer = setTimeout(function () {
      toast.classList.remove('opacity-100', 'translate-y-0');
      toast.classList.add('opacity-0', 'pointer-events-none', 'translate-y-2');
    }, ms);
  }

  function fallbackExecCopy(text, successMsg) {
    if (typeof document === 'undefined') return;
    var ta = document.createElement('textarea');
    ta.value = String(text == null ? '' : text);
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      if (typeof global.showToast === 'function') global.showToast(successMsg || 'Panoya kopyalandı!');
    } catch (_) {
      if (typeof global.showToast === 'function') global.showToast('Kopyalama başarısız oldu.');
    }
    document.body.removeChild(ta);
  }

  function safeCopyFallback(text, successMsg) {
    var msg = successMsg || 'Panoya kopyalandı!';
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(String(text == null ? '' : text)).then(function () {
        if (typeof global.showToast === 'function') global.showToast(msg);
      }).catch(function () {
        fallbackExecCopy(text, msg);
      });
    } else {
      fallbackExecCopy(text, msg);
    }
  }

  if (typeof global.showToast !== 'function') {
    global.showToast = showToastFallback;
  }
  if (typeof global.copyToClipboard !== 'function') {
    global.copyToClipboard = safeCopyFallback;
  }
  if (typeof global.safeCopyToClipboard !== 'function') {
    global.safeCopyToClipboard = safeCopyFallback;
  }

  function isLoggedIn() {
    if (isStandalone) return false;
    if (typeof global.isLoggedIn === 'function' && global.isLoggedIn !== isLoggedIn) {
      try { return Boolean(global.isLoggedIn()); } catch (_) {}
    }
    try { return Boolean(global.localStorage && global.localStorage.getItem('vibe_token')); } catch (_) {}
    return false;
  }

  function getUser() {
    if (isStandalone) return null;
    if (typeof global.getCurrentUser === 'function') {
      try { return global.getCurrentUser(); } catch (_) {}
    }
    try {
      var raw = global.localStorage && global.localStorage.getItem('vibe_user');
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function getAuthHeader() {
    if (isStandalone) return {};
    try {
      var token = global.localStorage && global.localStorage.getItem('vibe_token');
      return token ? { Authorization: 'Bearer ' + token } : {};
    } catch (_) {
      return {};
    }
  }

  function nsKey(appId, key) {
    return 'vibe_sa:' + (appId || 'app') + ':' + key;
  }

  var storage = {
    get: function (appId, key, fallback) {
      var storageKey = isStandalone ? nsKey(appId, key) : key;
      try {
        var raw = global.localStorage ? global.localStorage.getItem(storageKey) : null;
        if (raw === null || raw === undefined) return fallback !== undefined ? fallback : null;
        try { return JSON.parse(raw); } catch (_) { return raw; }
      } catch (_) {
        return fallback !== undefined ? fallback : null;
      }
    },

    set: async function (appId, key, value) {
      var storageKey = isStandalone ? nsKey(appId, key) : key;
      if (!isStandalone && typeof global.saveAppUserData === 'function') {
        await global.saveAppUserData(appId, key, value);
        return true;
      }
      try {
        if (global.localStorage) {
          global.localStorage.setItem(storageKey, typeof value === 'string' ? value : JSON.stringify(value));
        }
        return true;
      } catch (_) {
        return false;
      }
    },

    remove: async function (appId, key) {
      var storageKey = isStandalone ? nsKey(appId, key) : key;
      try {
        if (global.localStorage) global.localStorage.removeItem(storageKey);
      } catch (_) {}
      if (!isStandalone && isLoggedIn() && appId) {
        try {
          await fetch('/api/user-data/' + encodeURIComponent(appId) + '/' + encodeURIComponent(key), {
            method: 'DELETE',
            headers: getAuthHeader(),
            credentials: 'include'
          });
        } catch (_) {}
      }
      return true;
    },

    sync: async function (appId) {
      if (isStandalone) return null;
      if (typeof global.syncAppUserData === 'function') {
        return global.syncAppUserData(appId);
      }
      return null;
    }
  };


  // -------------------------------------------------------------
  // 4. Native Sanitizer API (setHTML) & Safe DOM Helpers
  // -------------------------------------------------------------
  if (typeof global.vibeEscapeHTML !== 'function') {
    global.vibeEscapeHTML = function (str) {
      return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    };
  }

  function isSafeSvgImageDataUrl(val) {
    var raw = String(val || '').trim();
    var m = raw.match(/^data:image\/svg\+xml(?:;(?:charset=utf-8|utf8|base64))?,([\s\S]+)$/i);
    if (!m) return false;
    var header = raw.slice(0, raw.indexOf(',')).toLowerCase();
    var payload = m[1];
    var decoded = '';
    try {
      decoded = header.indexOf(';base64') !== -1 ? atob(payload.replace(/\s+/g, '')) : decodeURIComponent(payload);
    } catch (_) {
      return false;
    }
    var clean = decoded.replace(/[\u0000-\u0020]+/g, ' ').trim();
    if (!/^<svg[\s>]/i.test(clean)) return false;
    if (/<(?:script|foreignobject|iframe|object|embed|use|a)\b/i.test(clean)) return false;
    if (/\son[a-z]+\s*=|javascript:|vbscript:|data:text\/html/i.test(clean)) return false;
    return true;
  }

  function isDangerousUrlAttr(val) {
    var normalized = String(val || '').replace(/[\u0000-\u0020]+/g, '').toLowerCase();
    return normalized.indexOf('javascript:') === 0 ||
      normalized.indexOf('vbscript:') === 0 ||
      normalized.indexOf('data:text/html') === 0 ||
      normalized.indexOf('data:image/svg+xml') === 0 ||
      normalized.indexOf('data:application/') === 0;
  }

  var SAFE_WIDTH_RE = /^\d+(?:\.\d+)?(?:%|px|rem|em)$/;
  var SAFE_COLOR_RE = /^(?:#[0-9a-f]{3,8}|rgba?\([0-9.,\s%]+\)|white|black|transparent|inherit)$/i;
  var SAFE_BG_RE = /^(?:#[0-9a-f]{3,8}|rgba?\([0-9.,\s%]+\)|linear-gradient\([a-z0-9#%,.\s()-]+\)|white|black|transparent)$/i;
  var SAFE_VT_RE = /^[a-z0-9_-]+$/i;

  function applySafeStyles(root) {
    if (!root || typeof root.querySelectorAll !== 'function') return;
    var targets = [];
    if (root.nodeType === 1) targets.push(root);
    root.querySelectorAll('[data-vibe-w],[data-vibe-bg],[data-vibe-color],[data-vibe-border-color],[data-vibe-vt-name]').forEach(function (el) {
      targets.push(el);
    });
    for (var i = 0; i < targets.length; i += 1) {
      var el = targets[i];
      var w = el.getAttribute('data-vibe-w');
      if (w && SAFE_WIDTH_RE.test(w.trim())) el.style.width = w.trim();
      var bg = el.getAttribute('data-vibe-bg');
      if (bg && SAFE_BG_RE.test(bg.trim())) el.style.background = bg.trim();
      var col = el.getAttribute('data-vibe-color');
      if (col && SAFE_COLOR_RE.test(col.trim())) el.style.color = col.trim();
      var bc = el.getAttribute('data-vibe-border-color');
      if (bc && SAFE_COLOR_RE.test(bc.trim())) el.style.borderColor = bc.trim();
      var vt = el.getAttribute('data-vibe-vt-name');
      if (vt && SAFE_VT_RE.test(vt.trim())) {
        el.style.viewTransitionName = vt.trim();
        el.style.viewTransitionClass = 'vibe-vt-card';
      }
    }
  }
  if (typeof global.vibeApplySafeStyles !== 'function') {
    global.vibeApplySafeStyles = applySafeStyles;
  }

  function sanitizeContainer(htmlString, targetEl) {
    var raw = String(htmlString == null ? '' : htmlString);
    var tag = targetEl && targetEl.tagName ? targetEl.tagName.toUpperCase() : '';
    var isSvgCtx = !!(targetEl && targetEl.namespaceURI === 'http://www.w3.org/2000/svg');
    var wrapped = raw;
    var selector = null;
    if (tag === 'TBODY' || tag === 'THEAD' || tag === 'TFOOT') {
      wrapped = '<table><tbody>' + raw + '</tbody></table>';
      selector = 'tbody';
    } else if (tag === 'TABLE') {
      wrapped = '<table>' + raw + '</table>';
      selector = 'table';
    } else if (tag === 'TR') {
      wrapped = '<table><tbody><tr>' + raw + '</tr></tbody></table>';
      selector = 'tr';
    } else if (tag === 'SELECT' || tag === 'OPTGROUP') {
      wrapped = '<select>' + raw + '</select>';
      selector = 'select';
    } else if (isSvgCtx) {
      wrapped = '<svg xmlns="http://www.w3.org/2000/svg">' + raw + '</svg>';
      selector = 'svg';
    }
    var doc = new DOMParser().parseFromString(wrapped, 'text/html');
    var container = (selector ? doc.querySelector(selector) : null) || doc.body;
    if (!container) return doc.body;
    container.querySelectorAll('script, iframe, object, embed, base, meta, style, link, template, foreignobject, animate, animatetransform, animatemotion, set, handler').forEach(function (n) { n.remove(); });
    container.querySelectorAll('*').forEach(function (node) {
      var nodeTag = node.tagName ? node.tagName.toLowerCase() : '';
      var attrs = Array.prototype.slice.call(node.attributes || []);
      for (var i = 0; i < attrs.length; i += 1) {
        var name = attrs[i].name.toLowerCase();
        var val = (attrs[i].value || '').trim();
        if (name.indexOf('on') === 0 || name === 'srcdoc' || name === 'srcset' || name === 'style') {
          node.removeAttribute(attrs[i].name);
        } else if (name === 'href' || name === 'src' || name === 'xlink:href' || name === 'action' || name === 'formaction' || name === 'poster' || name === 'background') {
          if (nodeTag === 'use') {
            if (val.indexOf('#') !== 0) node.removeAttribute(attrs[i].name);
          } else if (isDangerousUrlAttr(val)) {
            if (!(nodeTag === 'img' && name === 'src' && isSafeSvgImageDataUrl(val))) {
              node.removeAttribute(attrs[i].name);
            }
          }
        }
      }
    });
    return container;
  }

  function sanitizeFragment(htmlString, targetEl) {
    var container = sanitizeContainer(htmlString, targetEl);
    var frag = document.createDocumentFragment();
    while (container && container.firstChild) {
      frag.appendChild(document.adoptNode(container.firstChild));
    }
    global.vibeApplySafeStyles(frag);
    return frag;
  }

  if (typeof global.vibeSetHTML !== 'function') {
    global.vibeSetHTML = function (el, htmlString, options) {
      if (!el) return;
      var raw = String(htmlString == null ? '' : htmlString);
      el.replaceChildren(sanitizeFragment(raw, el));
    };
  }

  if (typeof global.vibeAppendHTML !== 'function') {
    global.vibeAppendHTML = function (el, htmlString) {
      if (!el) return;
      el.appendChild(sanitizeFragment(htmlString, el));
    };
  }


  // -------------------------------------------------------------
  // 4.5. Runtime DOM XSS Sink Guard (Element.prototype.innerHTML & DOMParser)
  // -------------------------------------------------------------
  (function installDomXssSinkGuard() {
    if (global.__VIBE_DOM_SINK_GUARD__) return;
    global.__VIBE_DOM_SINK_GUARD__ = true;
    try {
      var proto = typeof Element !== 'undefined' ? Element.prototype : null;
      var desc = proto ? Object.getOwnPropertyDescriptor(proto, 'innerHTML') : null;
      if (desc && typeof desc.set === 'function' && typeof desc.get === 'function') {
        var nativeSet = desc.set;
        var nativeGet = desc.get;
        global.vibeSanitizeHTML = function (htmlString, targetEl) {
          var raw = String(htmlString == null ? '' : htmlString);
          if (!raw || raw.indexOf('<') === -1) return raw;
          var container = sanitizeContainer(raw, targetEl);
          return nativeGet.call(container);
        };
        Object.defineProperty(proto, 'innerHTML', {
          configurable: true,
          enumerable: desc.enumerable,
          get: function () {
            return nativeGet.call(this);
          },
          set: function (val) {
            if (this && this.tagName === 'TEMPLATE') {
              nativeSet.call(this, val);
              return;
            }
            nativeSet.call(this, global.vibeSanitizeHTML(val, this));
            global.vibeApplySafeStyles(this);
          }
        });
      }
    } catch (_) {}
  })();

  function encodeToken(str) {
    var input = String(str == null ? '' : str);
    try {
      var bytes = new TextEncoder().encode(input);
      var bin = '';
      for (var i = 0; i < bytes.length; i += 1) {
        bin += String.fromCharCode(bytes[i]);
      }
      return 's:' + btoa(bin);
    } catch (_) {
      return 's:' + btoa(unescape(encodeURIComponent(input)));
    }
  }

  function bindDialogLightDismiss(dialog) {
    if (!dialog || dialog._vibeConfirmDismissBound) return;
    if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) return;
    dialog._vibeConfirmDismissBound = true;
    var outside = function (e) {
      var r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    var pressedOutside = false;
    dialog.addEventListener('pointerdown', function (e) { pressedOutside = outside(e); });
    dialog.addEventListener('pointerup', function (e) { if (pressedOutside && outside(e)) dialog.close(); });
  }

  function confirmDialog(message, opts) {
    var options = opts || {};
    var title = options.title || 'İşlemi Onayla';
    var confirmLabel = options.confirmLabel || 'Onayla';
    var cancelLabel = options.cancelLabel || 'Vazgeç';
    var destructive = options.destructive !== false;
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
      return Promise.resolve(typeof global.confirm === 'function' ? global.confirm(String(message || '')) : false);
    }
    var dlg = document.getElementById('vibe-confirm-dialog');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'vibe-confirm-dialog';
      dlg.className = 'vibe-dialog vibe-confirm-dialog';
      dlg.setAttribute('aria-labelledby', 'vibe-confirm-title');
      dlg.setAttribute('closedby', 'any');

      var form = document.createElement('form');
      form.method = 'dialog';
      form.className = 'vibe-confirm-body';

      var h1 = document.createElement('h1');
      h1.id = 'vibe-confirm-title';
      h1.className = 'vibe-confirm-title';

      var p = document.createElement('p');
      p.id = 'vibe-confirm-message';
      p.className = 'vibe-confirm-message';

      var actions = document.createElement('div');
      actions.className = 'vibe-confirm-actions';

      var cancelBtn = document.createElement('button');
      cancelBtn.type = 'submit';
      cancelBtn.value = 'cancel';
      cancelBtn.id = 'vibe-confirm-cancel';
      cancelBtn.className = 'vibe-confirm-btn vibe-confirm-btn-cancel';
      cancelBtn.setAttribute('autofocus', '');

      var okBtn = document.createElement('button');
      okBtn.type = 'submit';
      okBtn.value = 'confirm';
      okBtn.id = 'vibe-confirm-ok';
      okBtn.className = 'vibe-confirm-btn vibe-confirm-btn-danger';

      actions.appendChild(cancelBtn);
      actions.appendChild(okBtn);
      form.appendChild(h1);
      form.appendChild(p);
      form.appendChild(actions);
      dlg.appendChild(form);
      document.body.appendChild(dlg);
    }
    if (typeof dlg.showModal !== 'function') {
      return Promise.resolve(typeof global.confirm === 'function' ? global.confirm(String(message || '')) : false);
    }
    var titleEl = document.getElementById('vibe-confirm-title');
    var msgEl = document.getElementById('vibe-confirm-message');
    var cancelEl = document.getElementById('vibe-confirm-cancel');
    var okEl = document.getElementById('vibe-confirm-ok');
    if (titleEl) titleEl.textContent = String(title);
    if (msgEl) msgEl.textContent = String(message || '');
    if (cancelEl) cancelEl.textContent = String(cancelLabel);
    if (okEl) {
      okEl.textContent = String(confirmLabel);
      okEl.className = destructive
        ? 'vibe-confirm-btn vibe-confirm-btn-danger'
        : 'vibe-confirm-btn vibe-confirm-btn-primary';
    }
    bindDialogLightDismiss(dlg);
    dlg.returnValue = '';
    return new Promise(function (resolve) {
      dlg.addEventListener('close', function () {
        var rv = dlg.returnValue;
        dlg.returnValue = '';
        resolve(rv === 'confirm');
      }, { once: true });
      dlg.showModal();
    });
  }

  function promptDialog(message, defaultValue, opts) {
    var options = opts || {};
    var title = options.title || 'Bilgi Girişi';
    var confirmLabel = options.confirmLabel || 'Kaydet';
    var cancelLabel = options.cancelLabel || 'Vazgeç';
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
      return Promise.resolve(typeof global.prompt === 'function' ? global.prompt(String(message || ''), defaultValue || '') : null);
    }
    var dlg = document.getElementById('vibe-prompt-dialog');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'vibe-prompt-dialog';
      dlg.className = 'vibe-dialog vibe-confirm-dialog';
      dlg.setAttribute('aria-labelledby', 'vibe-prompt-title');
      dlg.setAttribute('closedby', 'any');

      var form = document.createElement('form');
      form.method = 'dialog';
      form.className = 'vibe-confirm-body';

      var h1 = document.createElement('h1');
      h1.id = 'vibe-prompt-title';
      h1.className = 'vibe-confirm-title';

      var p = document.createElement('p');
      p.id = 'vibe-prompt-message';
      p.className = 'vibe-confirm-message';

      var input = document.createElement('input');
      input.type = 'text';
      input.id = 'vibe-prompt-input';
      input.className = 'w-full mt-3 px-3 py-2 rounded-xl bg-white border border-mistral-hairline text-sm text-mistral-ink focus:outline-none';
      input.setAttribute('autofocus', '');
      input.setAttribute('required', '');

      var actions = document.createElement('div');
      actions.className = 'vibe-confirm-actions';

      var cancelBtn = document.createElement('button');
      cancelBtn.type = 'submit';
      cancelBtn.value = 'cancel';
      cancelBtn.setAttribute('formnovalidate', '');
      cancelBtn.className = 'vibe-confirm-btn vibe-confirm-btn-cancel';
      cancelBtn.textContent = cancelLabel;

      var okBtn = document.createElement('button');
      okBtn.type = 'submit';
      okBtn.value = 'confirm';
      okBtn.id = 'vibe-prompt-ok';
      okBtn.className = 'vibe-confirm-btn vibe-confirm-btn-primary';
      okBtn.textContent = confirmLabel;

      actions.appendChild(cancelBtn);
      actions.appendChild(okBtn);
      form.appendChild(h1);
      form.appendChild(p);
      form.appendChild(input);
      form.appendChild(actions);
      dlg.appendChild(form);
      document.body.appendChild(dlg);
    }
    if (typeof dlg.showModal !== 'function') {
      return Promise.resolve(typeof global.prompt === 'function' ? global.prompt(String(message || ''), defaultValue || '') : null);
    }
    var titleEl = document.getElementById('vibe-prompt-title');
    var msgEl = document.getElementById('vibe-prompt-message');
    var inputEl = document.getElementById('vibe-prompt-input');
    var okEl = document.getElementById('vibe-prompt-ok');
    if (titleEl) titleEl.textContent = String(title);
    if (msgEl) msgEl.textContent = String(message || '');
    if (inputEl) inputEl.value = String(defaultValue == null ? '' : defaultValue);
    if (okEl) okEl.textContent = String(confirmLabel);
    bindDialogLightDismiss(dlg);
    dlg.returnValue = '';
    return new Promise(function (resolve) {
      dlg.addEventListener('close', function () {
        var rv = dlg.returnValue;
        dlg.returnValue = '';
        if (rv === 'confirm' && inputEl) {
          var v = inputEl.value.trim();
          resolve(v || null);
        } else {
          resolve(null);
        }
      }, { once: true });
      dlg.showModal();
    });
  }

  global.vibeEncodeToken = encodeToken;
  global.vibeConfirm = confirmDialog;
  global.vibePrompt = promptDialog;

  global.VibeRuntime = {
    version: '1.3.0',
    mode: isStandalone ? 'standalone' : 'monorepo',
    isStandalone: isStandalone,
    isMonorepo: !isStandalone,
    isLoggedIn: isLoggedIn,
    getUser: getUser,
    getAuthHeader: getAuthHeader,
    showToast: function (m, d) { return global.showToast(m, d); },
    copyToClipboard: function (t, m) { return global.safeCopyToClipboard(t, m); },
    setHTML: function (el, h) { return global.vibeSetHTML(el, h); },
    appendHTML: function (el, h) { return global.vibeAppendHTML(el, h); },
    encodeToken: encodeToken,
    confirm: confirmDialog,
    prompt: promptDialog,
    storage: storage
  };

  // ===== VibeDelegate: CSP uyumlu delegated event köprüsü (v1.0.0) =====
  

  if (global.VibeDelegate) return;

  var BUBBLE_EVENTS = ['click', 'change', 'input', 'keydown', 'keyup', 'submit', 'focus', 'blur', 'error', 'load'];

  function b64decode(s) {
    try {
      var bin = atob(s);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder('utf-8').decode(bytes);
    } catch (e) {
      return '';
    }
  }

  function decodeArg(token) {
    if (token === '$el.value') return '$el.value';
    if (token === '$event') return '$event';
    if (token.indexOf('s:') === 0) return b64decode(token.slice(2));
    if (token.indexOf('n:') === 0) return Number(token.slice(2));
    if (token.indexOf('t:') === 0) return token.slice(2); // template literal: render anında değerleşmiş olur
    return token;
  }

  var DELEGATE_BLOCKLIST = new Set([
    'eval', 'Function', 'fetch', 'XMLHttpRequest', 'open', 'alert', 'confirm', 'prompt',
    'setTimeout', 'setInterval', 'postMessage', 'saveAppUserData', 'syncAppUserData',
    'logout', 'vibeSetHTML', 'vibeAppendHTML', 'vibeSanitizeHTML', 'importScripts',
    'navigator', 'location', 'history'
  ]);

  function resolveFn(name) {
    if (typeof name !== 'string' || !/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name)) return null;
    if (DELEGATE_BLOCKLIST.has(name)) return null;
    if (!Object.prototype.hasOwnProperty.call(global, name)) return null;
    var fn = global[name];
    if (typeof fn !== 'function') return null;
    try {
      if (/\[native code\]/.test(Function.prototype.toString.call(fn))) return null;
    } catch (_) {
      return null;
    }
    return fn;
  }

  function runPayload(el, evt, payload) {
    var parts = String(payload || '').split('|');
    var head = parts[0];

    // --- özel komutlar ---
    if (head === 'enter') {
      if (evt && evt.key === 'Enter') {
        var ef = resolveFn(parts[1]);
        if (ef) ef.call(el);
      }
      return;
    }
    if (head === 'selfclose') {
      if (evt && evt.target === el) {
        var sf = resolveFn(parts[1]);
        if (sf) sf.call(el);
      }
      return;
    }
    if (head === 'seq') {
      for (var i = 1; i < parts.length; i++) {
        var qf = resolveFn(parts[i]);
        if (qf) qf.call(el);
      }
      return;
    }
    if (head === 'setInputValueThen') {
      var target = document.getElementById(b64decode(parts[1].slice(2)));
      if (target) target.value = b64decode(parts[2].slice(2));
      var cf = resolveFn(parts[3]);
      if (cf) cf.call(el);
      return;
    }
    if (head === 'rangeLabel') {
      var label = document.getElementById(b64decode((parts[1] || 's:').slice(2)));
      var suffix = parts[2] && parts[2].indexOf('s:') === 0 ? b64decode(parts[2].slice(2)) : '';
      if (label) label.textContent = (el.value || '') + suffix;
      if (parts[3]) {
        var rf = resolveFn(parts[3]);
        if (rf) rf.call(el);
      }
      return;
    }
    if (head === 'focusEl') {
      var fe = document.getElementById(b64decode(parts[1].slice(2)));
      if (fe && typeof fe.focus === 'function') fe.focus();
      return;
    }
    if (head === 'stopprop') {
      if (evt && evt.stopPropagation) evt.stopPropagation();
      var pf = resolveFn(parts[1]);
      var pargs = [];
      for (var s = 2; s < parts.length; s++) {
        if (!parts[s]) continue;
        var pd = decodeArg(parts[s]);
        if (pd === '$el.value') pd = el.value;
        else if (pd === '$event') pd = evt;
        pargs.push(pd);
      }
      if (pf) pf.apply(el, pargs);
      return;
    }
    if (head === 'seq2stop') {
      // seq2stop|fn1|arg|fn2|arg — fn1(args); fn2(args); (ilk çağrı öncesi stopPropagation yok)
      var pairs = parts.slice(1);
      for (var q = 0; q + 1 < pairs.length; q += 2) {
        var sf2 = resolveFn(pairs[q]);
        var sa2 = [];
        if (pairs[q + 1]) {
          var sd2 = decodeArg(pairs[q + 1]);
          if (sd2 === '$el.value') sd2 = el.value;
          else if (sd2 === '$event') sd2 = evt;
          sa2.push(sd2);
        }
        if (sf2) sf2.apply(el, sa2);
      }
      return;
    }
    if (head === 'selectThenReset') {
      if (el.value) {
        var tf = resolveFn(parts[1]);
        if (tf) tf(el.value);
        el.value = '';
      }
      return;
    }

    // --- normal çağrı: fn + argümanlar ---
    var fn = resolveFn(head);
    if (!fn) return;
    var args = [];
    for (var j = 1; j < parts.length; j++) {
      if (!parts[j]) continue;
      var decoded = decodeArg(parts[j]);
      if (decoded === '$el.value') decoded = el.value;
      else if (decoded === '$event') decoded = evt;
      args.push(decoded);
    }
    fn.apply(el, args);
  }

  function handle(evt) {
    var el = evt.target && evt.target.closest ? evt.target.closest('[data-vibe-on' + evt.type + ']') : null;
    if (!el) return;
    var payload = el.getAttribute('data-vibe-on' + evt.type);
    if (!payload) return;
    try {
      runPayload(el, evt, payload);
    } catch (e) {
      if (global.console && console.warn) console.warn('[VibeDelegate]', e && e.message);
    }
  }

  // focus/blur/error bubble olmaz → capture fazında dinle
  BUBBLE_EVENTS.forEach(function (name) {
    var useCapture = (name === 'focus' || name === 'blur' || name === 'error' || name === 'load');
    document.addEventListener(name, handle, useCapture);
  });

  // data-vibe-img-fallback="jpgpng|<fallbackUrl>" ve data-vibe-fallback-src="<base64OrUrl>"
  document.addEventListener('error', function (evt) {
    var el = evt.target;
    if (!el || !el.getAttribute) return;
    var spec = el.getAttribute('data-vibe-img-fallback');
    if (spec && spec.indexOf('jpgpng|') === 0) {
      var fallback = spec.slice(7);
      if (/\.jpg(\?|$)/i.test(el.src) && !el.dataset.pngTried) {
        el.dataset.pngTried = '1';
        el.src = el.src.slice(0, el.src.lastIndexOf('.jpg')) + '.png';
      } else if (el.src !== fallback) {
        el.src = fallback;
      }
      return;
    }
    var fbSrc = el.getAttribute('data-vibe-fallback-src');
    if (fbSrc && !el.dataset.vibeFbTried) {
      el.dataset.vibeFbTried = '1';
      var decodedFb = /^https?:\/\//i.test(fbSrc) ? fbSrc : b64decode(fbSrc);
      if (/^https?:\/\//i.test(decodedFb) && el.src !== decodedFb) {
        el.src = decodedFb;
      }
    }
  }, true);

  global.VibeDelegate = { runPayload: runPayload, handle: handle };
})(typeof window !== 'undefined' ? window : globalThis);