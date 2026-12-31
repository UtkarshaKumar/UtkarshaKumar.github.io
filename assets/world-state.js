/* World-State layer: one typed state object for theme, motion, light, and route.
   Vanilla JS, no dependencies. Contract choices persist in localStorage and travel in the URL. */
(function () {
  'use strict';

  var html = document.documentElement;
  var body = document.body;
  if (!body || !body.classList.contains('ws')) return;

  // One field-light instrument: rail on desktop, same dial cloned into the mobile menu.
  (function mountMobileDial() {
    var menu = document.getElementById('mobile-menu');
    var railDial = document.querySelector('.ws-rail .ws-dial');
    if (!menu || !railDial || menu.querySelector('.ws-mobile-light')) return;
    var wrap = document.createElement('div');
    wrap.className = 'ws-mobile-light';
    var clone = railDial.cloneNode(true);
    clone.querySelectorAll('[id]').forEach(function (el) { el.removeAttribute('id'); });
    wrap.appendChild(clone);
    var motionRow = menu.querySelector('.ws-mobile-motion');
    if (motionRow && motionRow.parentNode) motionRow.insertAdjacentElement('afterend', wrap);
    else menu.insertBefore(wrap, menu.firstChild);
  })();

  var MOTION_COPY = {
    full: { name: 'Full', note: 'Drifting field, eased pointer, animated pages' },
    calm: { name: 'Calm', note: 'Steady field, direct pointer, quick fades' },
    still: { name: 'Still', note: 'Frozen field, instant changes' }
  };

  // A live sample and plain-language note beside the contract so each tier is legible on click.
  (function mountMotionReadout() {
    function make() {
      var wrap = document.createElement('div');
      wrap.className = 'ws-motion-readout';
      wrap.innerHTML = '<div class="ws-motion-head"><span class="ws-label">Motion</span><span class="ws-motion-name" data-ws-motion-name>Full</span></div>'
        + '<div class="ws-motion-sample" aria-hidden="true"></div>'
        + '<p class="ws-motion-note" data-ws-motion-note></p>';
      return wrap;
    }
    var railFoot = document.querySelector('.ws-rail-foot');
    if (railFoot && !railFoot.querySelector('.ws-motion-readout')) railFoot.appendChild(make());
    var mobileRow = document.querySelector('.ws-mobile-motion');
    if (mobileRow && mobileRow.parentNode && !mobileRow.parentNode.querySelector('.ws-motion-readout--mobile')) {
      var m = make();
      m.classList.add('ws-motion-readout--mobile');
      mobileRow.insertAdjacentElement('afterend', m);
    }
  })();

  var STORE = {
    motion: 'ws-motion',
    motionOverride: 'ws-motion-override',
    lightAuto: 'ws-light-auto',
    lightHour: 'ws-light-hour',
    lightName: 'ws-light'
  };
  var MOTIONS = ['full', 'calm', 'still'];
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var save = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
  var read = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function formatHour(v) { return v.toFixed(2).replace(/\.?0+$/, '') || '0'; }

  function bengaluruNow() {
    try {
      var parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false
      }).formatToParts(new Date());
      var hh = 0, mm = 0;
      parts.forEach(function (p) {
        if (p.type === 'hour') hh = parseInt(p.value, 10) % 24;
        if (p.type === 'minute') mm = parseInt(p.value, 10);
      });
      return { hh: hh, mm: mm, hour: hh + mm / 60 };
    } catch (e) {
      var d = new Date();
      return { hh: d.getHours(), mm: d.getMinutes(), hour: d.getHours() + d.getMinutes() / 60 };
    }
  }

  function lightName(h) {
    h = ((h % 24) + 24) % 24;
    if (h >= 5 && h < 8.5) return 'dawn';
    if (h >= 8.5 && h < 16.5) return 'day';
    if (h >= 16.5 && h < 19.5) return 'dusk';
    return 'night';
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function timeText(h) {
    var t = ((h % 24) + 24) % 24;
    var hh = Math.floor(t);
    var mm = Math.round((t - hh) * 60);
    if (mm === 60) { hh = (hh + 1) % 24; mm = 0; }
    return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
  }

  // ----- initial state: URL first, then storage, then device defaults -----
  var params = new URLSearchParams(window.location.search);

  var storedOverride = read(STORE.motionOverride) === 'true';

  var state = {
    motion: reduced ? 'still' : 'full',
    motionOverride: storedOverride,
    lightAuto: true,
    lightHour: 12
  };

  // OS Reduce Motion sets the default (Still). An explicit in-page choice overrides it.
  var storedMotion = read(STORE.motion);
  if (storedMotion && MOTIONS.indexOf(storedMotion) !== -1 && (!reduced || storedOverride)) state.motion = storedMotion;
  if (params.get('motion') && MOTIONS.indexOf(params.get('motion')) !== -1) {
    state.motion = params.get('motion');
    state.motionOverride = true;
  }

  var autoStored = read(STORE.lightAuto);
  if (autoStored === 'false') {
    state.lightAuto = false;
    var storedHour = parseFloat(read(STORE.lightHour));
    if (!isNaN(storedHour)) state.lightHour = clamp(storedHour, 0, 24);
  }
  var urlLight = params.get('light');
  if (urlLight !== null) {
    if (urlLight === 'auto') {
      state.lightAuto = true;
    } else {
      var parsed = parseFloat(urlLight);
      if (!isNaN(parsed)) {
        state.lightAuto = false;
        state.lightHour = clamp(parsed, 0, 24);
      }
    }
  }

  var currentHour = state.lightHour;

  // ----- apply state to the document -----
  var dialEls = Array.prototype.slice.call(document.querySelectorAll('[data-ws-dial]'));

  function apply() {
    var auto = state.lightAuto;
    if (auto) currentHour = bengaluruNow().hour;
    else currentHour = clamp(state.lightHour, 0, 24);
    var name = lightName(currentHour);

    html.setAttribute('data-light', name);
    html.setAttribute('data-motion', state.motion);
    if (state.motionOverride) html.setAttribute('data-motion-override', 'true');
    else html.removeAttribute('data-motion-override');

    var pos = (currentHour / 24) * 100;
    dialEls.forEach(function (dial) {
      dial.style.setProperty('--light-pos', pos.toFixed(2) + '%');
      var track = dial.querySelector('.ws-dial-track');
      if (track) {
        track.setAttribute('aria-valuenow', formatHour(currentHour));
        track.setAttribute('aria-valuetext', cap(name) + ' light, ' + timeText(currentHour) + (auto ? ', auto from Bengaluru time' : ''));
      }
      var readout = dial.querySelector('[data-ws-light-name]');
      if (readout) readout.textContent = cap(name) + ' · ' + timeText(currentHour) + (auto ? ' · Auto' : '');
      var autoBtn = dial.querySelector('[data-ws-light-auto]');
      if (autoBtn) autoBtn.setAttribute('aria-pressed', auto ? 'true' : 'false');
    });
    document.querySelectorAll('[data-motion-set]').forEach(function (btn) {
      var active = btn.getAttribute('data-motion-set') === state.motion;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    var copy = MOTION_COPY[state.motion] || MOTION_COPY.full;
    document.querySelectorAll('[data-ws-motion-name]').forEach(function (el) { el.textContent = copy.name; });
    document.querySelectorAll('[data-ws-motion-note]').forEach(function (el) { el.textContent = copy.note; });

    save(STORE.motion, state.motion);
    save(STORE.motionOverride, state.motionOverride ? 'true' : 'false');
    save(STORE.lightAuto, auto ? 'true' : 'false');
    save(STORE.lightHour, formatHour(currentHour));
    save(STORE.lightName, name);
    writeUrl();
    if (window.WorldField) window.WorldField.sync();
  }

  function writeUrl() {
    var q = new URLSearchParams(window.location.search);
    if (state.lightAuto) q.delete('light');
    else q.set('light', formatHour(state.lightHour));
    if (state.motion === (reduced ? 'still' : 'full')) q.delete('motion');
    else q.set('motion', state.motion);
    var query = q.toString();
    var next = window.location.pathname + (query ? '?' + query : '') + window.location.hash;
    try { history.replaceState(null, '', next); } catch (e) {}
  }

  function setMotion(m) {
    if (MOTIONS.indexOf(m) === -1) return;
    state.motion = m;
    state.motionOverride = true;
    apply();
  }
  function setLight(hour) {
    state.lightAuto = false;
    state.lightHour = clamp(hour, 0, 24);
    apply();
  }
  function setAuto() {
    state.lightAuto = true;
    apply();
  }

  // ----- controls -----
  document.querySelectorAll('[data-motion-set]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      setMotion(btn.getAttribute('data-motion-set'));
    });
  });

  dialEls.forEach(function (dial) {
    var track = dial.querySelector('.ws-dial-track');
    if (!track) return;

    dial.querySelectorAll('[data-ws-light-preset]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var v = parseFloat(btn.getAttribute('data-ws-light-preset'));
        if (!isNaN(v)) setLight(v);
      });
    });
    var autoBtn = dial.querySelector('[data-ws-light-auto]');
    if (autoBtn) autoBtn.addEventListener('click', setAuto);

    function hourFromEvent(ev) {
      var rect = track.getBoundingClientRect();
      if (!rect.width) return currentHour;
      return clamp(((ev.clientX - rect.left) / rect.width) * 24, 0, 24);
    }
    track.addEventListener('pointerdown', function (ev) {
      ev.preventDefault();
      track.setPointerCapture(ev.pointerId);
      track.classList.add('is-dragging');
      setLight(hourFromEvent(ev));
    });
    track.addEventListener('pointermove', function (ev) {
      if (!track.classList.contains('is-dragging')) return;
      setLight(hourFromEvent(ev));
    });
    function endDrag(ev) {
      if (!track.classList.contains('is-dragging')) return;
      track.classList.remove('is-dragging');
      try { track.releasePointerCapture(ev.pointerId); } catch (e) {}
    }
    track.addEventListener('pointerup', endDrag);
    track.addEventListener('pointercancel', endDrag);

    track.addEventListener('keydown', function (ev) {
      var h = currentHour;
      var step = ev.shiftKey ? 2 : 0.5;
      var handled = true;
      switch (ev.key) {
        case 'ArrowLeft': case 'ArrowDown': h = h - step; break;
        case 'ArrowRight': case 'ArrowUp': h = h + step; break;
        case 'PageDown': h = h - 2; break;
        case 'PageUp': h = h + 2; break;
        case 'Home': h = 0; break;
        case 'End': h = 24; break;
        default: handled = false;
      }
      if (!handled) return;
      ev.preventDefault();
      setLight(h);
    });
  });

  // ----- clock and auto light refresh -----
  function updateClock() {
    var now = bengaluruNow();
    var text = (now.hh < 10 ? '0' : '') + now.hh + ':' + (now.mm < 10 ? '0' : '') + now.mm;
    document.querySelectorAll('#ws-clock').forEach(function (el) { el.textContent = text + ' IST'; });
    if (state.lightAuto) apply();
  }
  updateClock();
  window.setInterval(updateClock, 20000);

  // ----- active rail link -----
  (function markRail() {
    var path = window.location.pathname;
    var section = 'index';
    if (/\/writing\/|writing\.html$/.test(path)) section = 'writing';
    if (/case-studies\//.test(path)) section = 'writing';
    if (/projects\.html$/.test(path)) section = 'projects';
    if (/experience\.html$/.test(path)) section = 'experience';
    if (/about\.html$/.test(path)) section = 'about';
    if (/contact\.html$/.test(path)) section = 'contact';
    document.querySelectorAll('.ws-rail-nav a[data-nav]').forEach(function (a) {
      if (a.getAttribute('data-nav') === section) a.setAttribute('aria-current', 'page');
    });
  })();

  // ----- transform pages get a reading progress line -----
  (function progress() {
    var article = document.querySelector('.article-body, .case-study, #guide-body .case-study');
    if (!article) return;
    var bar = document.createElement('div');
    bar.className = 'ws-progress';
    bar.setAttribute('aria-hidden', 'true');
    bar.innerHTML = '<span></span>';
    document.body.appendChild(bar);
    var ticking = false;
    function update() {
      ticking = false;
      var rect = article.getBoundingClientRect();
      var start = window.innerHeight * 0.82;
      var total = rect.height - window.innerHeight * 0.55;
      var p = total > 0 ? (start - rect.top) / total : 0;
      p = clamp(p, 0, 1);
      bar.style.setProperty('--read-progress', p.toFixed(4));
    }
    function onScroll() {
      if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    update();
  })();

  // ----- field canvas: contour strata that respond to light and motion -----
  window.WorldField = (function () {
    var host = document.querySelector('#hero, .subpage-hero');
    if (!host) return { sync: function () {} };
    var canvas = document.createElement('canvas');
    canvas.className = 'ws-field-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    host.insertBefore(canvas, host.firstChild);
    var ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) return { sync: function () {} };

    var w = 0, h = 0, dpr = 1;
    var pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    var raf = null, last = 0, t0 = performance.now();
    var fieldColor = 'rgba(33,71,91,0.22)';

    function resize() {
      var rect = host.getBoundingClientRect();
      w = Math.max(1, rect.width);
      h = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      readColor();
      draw(performance.now());
    }

    function readColor() {
      var v = getComputedStyle(html).getPropertyValue('--field-line').trim();
      if (v) fieldColor = v;
    }

    function draw(now) {
      if (!ctx) return;
      var motion = html.getAttribute('data-motion') || 'full';
      var light = html.getAttribute('data-light') || 'day';
      var time = motion === 'full' ? (now - t0) / 1000 : 0;
      var amp = light === 'night' ? 0.72 : light === 'dusk' ? 1.12 : light === 'dawn' ? 0.92 : 1;
      var drift = motion === 'full' ? time * 0.028 : 0;

      if (motion === 'full') {
        pointer.x += (pointer.tx - pointer.x) * 0.035;
        pointer.y += (pointer.ty - pointer.y) * 0.035;
      } else if (motion === 'calm') {
        pointer.x = pointer.tx;
        pointer.y = pointer.ty;
      } else {
        pointer.x = 0;
        pointer.y = 0;
      }

      ctx.clearRect(0, 0, w, h);
      var scrollShift = motion === 'full' ? clamp(window.scrollY * 0.06, 0, 120) : 0;
      var rows = Math.max(15, Math.round(h / 42));
      var step = w > 900 ? 9 : 12;
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = fieldColor;

      for (var i = 0; i < rows; i++) {
        var baseY = (i / (rows - 1)) * (h * 1.06) - h * 0.03;
        ctx.beginPath();
        for (var x = -20; x <= w + 20; x += step) {
          var nx = x / Math.max(w, 1);
          var y = baseY
            + Math.sin(x * 0.0042 + i * 0.52 + drift) * 15 * amp
            + Math.sin(x * 0.0013 - i * 0.2 + drift * 0.6) * 34 * amp
            + Math.cos(x * 0.0071 + i * 0.87 + time * 0.004) * 6
            + (pointer.x * 12)
            + Math.sin(i * 0.4) * pointer.y * 8
            - scrollShift * (0.4 + 0.25 * Math.sin(i * 0.3));
          if (x === -20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // A few tiny coordinate ticks that make the field read as a chart
      ctx.fillStyle = fieldColor;
      var ticks = 7;
      for (var t = 0; t < ticks; t++) {
        var tx = ((t + 0.6) / ticks) * w;
        var ty = h * 0.5 + Math.sin(t * 1.7 + 0.4) * h * 0.2;
        ctx.beginPath();
        ctx.arc(tx, ty, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function loop(now) {
      if (now - last > 42) {
        last = now;
        draw(now);
      }
      if ((html.getAttribute('data-motion') || 'full') === 'full' && !document.hidden) {
        raf = window.requestAnimationFrame(loop);
      } else {
        raf = null;
      }
    }

    function start() {
      if (raf) return;
      if ((html.getAttribute('data-motion') || 'full') !== 'full' || document.hidden) return;
      raf = window.requestAnimationFrame(loop);
    }

    function stop() {
      if (raf) { window.cancelAnimationFrame(raf); raf = null; }
    }

    function sync() {
      readColor();
      draw(performance.now());
      stop();
      start();
    }

    host.addEventListener('pointermove', function (ev) {
      if ((html.getAttribute('data-motion') || 'full') === 'still') return;
      var rect = host.getBoundingClientRect();
      pointer.tx = clamp((ev.clientX - rect.left) / rect.width - 0.5, -0.5, 0.5);
      pointer.ty = clamp((ev.clientY - rect.top) / rect.height - 0.5, -0.5, 0.5);
      if ((html.getAttribute('data-motion') || 'full') === 'calm') draw(performance.now());
    });
    host.addEventListener('pointerleave', function () {
      pointer.tx = 0; pointer.ty = 0;
      if ((html.getAttribute('data-motion') || 'full') === 'calm') draw(performance.now());
    });

    var resizeTimer = null;
    function onResize() {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(resize, 120);
    }
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', function () {
      if ((html.getAttribute('data-motion') || 'full') === 'calm') draw(performance.now());
    }, { passive: true });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop(); else start();
    });

    if (window.ResizeObserver) {
      new ResizeObserver(onResize).observe(host);
    }
    resize();
    start();

    return { sync: sync, redraw: function () { draw(performance.now()); } };
  })();

  // theme toggles from existing inline script mutate html.dark; refresh canvas colors
  if (window.MutationObserver) {
    var themeObserver = new MutationObserver(function (mutations) {
      for (var i = 0; i < mutations.length; i++) {
        if (mutations[i].attributeName === 'class') {
          if (window.WorldField) window.WorldField.sync();
          break;
        }
      }
    });
    themeObserver.observe(html, { attributes: true, attributeFilter: ['class'] });
  }

  // Mobile menu: group social links, lock page scroll while open, close on Escape or outside tap.
  document.addEventListener('DOMContentLoaded', function () {
    var burger = document.getElementById('hamburger');
    var menu = document.getElementById('mobile-menu');
    if (burger && menu) {
      burger.setAttribute('aria-controls', 'mobile-menu');
      var socialLinks = menu.querySelectorAll('a.m-accent');
      if (socialLinks.length && !menu.querySelector('.ws-mobile-socials')) {
        var socialWrap = document.createElement('div');
        socialWrap.className = 'ws-mobile-socials';
        socialLinks[0].parentNode.insertBefore(socialWrap, socialLinks[0]);
        Array.prototype.forEach.call(socialLinks, function (a) { socialWrap.appendChild(a); });
      }
      var syncLock = function () {
        body.classList.toggle('ws-menu-open', menu.classList.contains('open'));
      };
      if (window.MutationObserver) {
        var menuObserver = new MutationObserver(syncLock);
        menuObserver.observe(menu, { attributes: true, attributeFilter: ['class'] });
        menuObserver.observe(burger, { attributes: true, attributeFilter: ['class'] });
      }
      var closeMenu = function (refocus) {
        menu.classList.remove('open');
        burger.classList.remove('open');
        burger.setAttribute('aria-expanded', 'false');
        syncLock();
        if (refocus) burger.focus();
      };
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && menu.classList.contains('open')) closeMenu(true);
      });
      document.addEventListener('pointerdown', function (e) {
        if (!menu.classList.contains('open')) return;
        if (menu.contains(e.target) || burger.contains(e.target)) return;
        closeMenu(false);
      });
    }
  });

  // Mobile menu gets a search row; the top bar keeps only name and menu.
  document.addEventListener('DOMContentLoaded', function () {
    var trig = document.querySelector('.ss-trigger');
    var menu = document.getElementById('mobile-menu');
    if (!trig || !menu || menu.querySelector('.ws-mobile-search')) return;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ws-mobile-search';
    btn.setAttribute('aria-label', 'Search the site');
    btn.innerHTML = '<span>Search</span>';
    btn.addEventListener('click', function () {
      var burger = document.getElementById('hamburger');
      if (menu.classList.contains('open')) {
        menu.classList.remove('open');
        if (burger) {
          burger.classList.remove('open');
          burger.setAttribute('aria-expanded', 'false');
        }
      }
      trig.click();
    });
    var lightRow = menu.querySelector('.ws-mobile-light');
    if (lightRow) lightRow.insertAdjacentElement('afterend', btn);
    else menu.appendChild(btn);
  });

  // expose a small deterministic API for tests and the console
  window.WorldState = {
    get: function () {
      return {
        theme: html.classList.contains('dark') ? 'dark' : 'light',
        motion: state.motion,
        lightAuto: state.lightAuto,
        lightHour: currentHour,
        lightName: lightName(currentHour)
      };
    },
    setMotion: setMotion,
    setLight: setLight,
    setAuto: setAuto
  };

  apply();

  // ----- field companion: profile character with typed field notes -----
  (function companion() {
    var root = document.querySelector('.ws-companion');
    if (!root) return;
    var textEl = root.querySelector('[data-ws-char-text]');
    var srEl = root.querySelector('[data-ws-char-sr]');
    var countEl = root.querySelector('[data-ws-char-count]');
    var meterEl = root.querySelector('[data-ws-char-meter]');
    var clockEl = root.querySelector('[data-ws-char-clock]');
    var chipEls = Array.prototype.slice.call(root.querySelectorAll('.ws-char-chip'));
    if (!textEl) return;

    var LINES = [
      "Testing agent evals: what a reply must prove before it ships.",
      "Reading how businesses buy online: the B2B buying stack, step by step.",
      "Mapping 11 markets for a healthcare distributor's B2B commerce platform."
    ];
    var CYCLE = 6500;
    var TYPE_MS = 24;
    var LEAD_MS = 450;
    var index = 0;
    var raf = null;
    var ticker = null;
    var fadeTimer = null;
    var visible = true;

    function motion() { return html.getAttribute('data-motion') || 'full'; }
    function pad(n) { return (n < 10 ? '0' : '') + n; }

    function showLine(i, typed) {
      index = ((i % LINES.length) + LINES.length) % LINES.length;
      textEl.textContent = typed ? '' : LINES[index];
      if (srEl) srEl.textContent = LINES[index];
      if (countEl) countEl.textContent = pad(index + 1) + ' / ' + pad(LINES.length);
      if (meterEl) meterEl.style.transform = 'scaleX(0)';
      chipEls.forEach(function (chip, i) {
        chip.classList.toggle('is-active', i === index);
      });
    }

    function stop() {
      if (raf) { window.cancelAnimationFrame(raf); raf = null; }
      if (ticker) { window.clearInterval(ticker); ticker = null; }
      if (fadeTimer) { window.clearTimeout(fadeTimer); fadeTimer = null; }
    }

    function start() {
      stop();
      textEl.style.opacity = '1';
      var m = motion();
      if (m === 'still' || !visible || document.hidden) {
        showLine(0, false);
        return;
      }
      if (m === 'calm') {
        runCalm();
      } else {
        runFull();
      }
    }

    function runCalm() {
      showLine(0, false);
      ticker = window.setInterval(function () {
        if (!visible || document.hidden || motion() !== 'calm') return;
        textEl.style.opacity = '0';
        fadeTimer = window.setTimeout(function () {
          fadeTimer = null;
          if (!visible || document.hidden || motion() !== 'calm') return;
          showLine(index + 1, false);
          textEl.style.opacity = '1';
        }, 180);
      }, CYCLE);
    }

    function runFull() {
      var chars = -1;
      var lineStart = 0;
      var fading = false;
      showLine(0, true);

      function frame(now) {
        if (!visible || document.hidden || motion() !== 'full') { raf = null; return; }
        if (!lineStart) lineStart = now;
        var line = LINES[index];
        var elapsed = now - lineStart;
        var target = Math.min(line.length, Math.floor(Math.max(0, elapsed - LEAD_MS) / TYPE_MS));
        if (target !== chars) {
          chars = target;
          textEl.textContent = line.slice(0, chars);
        }
        if (meterEl) meterEl.style.transform = 'scaleX(' + Math.min(1, elapsed / CYCLE).toFixed(4) + ')';
        if (elapsed >= CYCLE && !fading) {
          fading = true;
          textEl.style.opacity = '0';
          fadeTimer = window.setTimeout(function () {
            fadeTimer = null;
            if (!visible || document.hidden || motion() !== 'full') return;
            showLine(index + 1, true);
            textEl.style.opacity = '1';
            chars = -1;
            lineStart = 0;
            fading = false;
            raf = window.requestAnimationFrame(frame);
          }, 200);
          return;
        }
        raf = window.requestAnimationFrame(frame);
      }
      raf = window.requestAnimationFrame(frame);
    }

    function tickClock() {
      if (!clockEl) return;
      try {
        var text = new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false
        }).format(new Date());
        clockEl.textContent = text + ' IST';
      } catch (e) {}
    }
    tickClock();
    window.setInterval(tickClock, 20000);

    if (window.IntersectionObserver) {
      new IntersectionObserver(function (entries) {
        var next = entries.some(function (entry) { return entry.isIntersecting; });
        if (next === visible) return;
        visible = next;
        if (visible) start(); else stop();
      }, { threshold: 0.05 }).observe(root);
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop(); else start();
    });
    if (window.MutationObserver) {
      new MutationObserver(start).observe(html, { attributes: true, attributeFilter: ['data-motion'] });
    }
    start();
  })();
})();
