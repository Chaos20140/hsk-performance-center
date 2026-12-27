/* HSK Performance Center — Seitenlogik.
   Wörtlich aus dem Claude-Design-Original übernommen; die Design-Runtime
   (DCLogic) ist durch den Shim am Ende ersetzt. Eingriffe sind mit
   "HSK-PATCH" markiert. GENERIERT — Änderungen in build/build.js machen. */
(function () {
  'use strict';

  class DCLogic {
    constructor() { this.state = {}; }
    setState(patch) { Object.assign(this.state, patch); if (this.__render) this.__render(); }
    forceUpdate() { if (this.__render) this.__render(); }
  }

  class Component extends DCLogic {
    state = { booting: true, menu: false, mapOn: false };
    componentDidMount() {
      this._alive = true;
      // HSK-PATCH 16: Telefon-Kennzeichen, bevor irgendetwas anderes läuft.
      // Die Design-Logik setzt `this._mobile` selbst in sync(); hier steht es
      // nur für das, was VOR dem ersten sync() gebraucht wird (Reel-Quellen).
      this._mobile = window.innerWidth <= 900;
      const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      // HSK-PATCH 2: Vorhang nur mit Vorhang-Markup, nie bei Anker-Aufruf
      const skipBoot = reduced || !document.querySelector('[data-if="booting"]') || !!location.hash;
      if (skipBoot) { this.setState({ booting: false }); this.skipIntroDelays(); }
      else {
        window.scrollTo(0, 0);
        document.documentElement.style.overflow = 'hidden';
        const t0 = performance.now();
        const tick = (now) => {
          if (!this._alive) return;
          const p = Math.min(1, (now - t0) / 1350);
          const el = document.querySelector('[data-pct]');
          if (el) el.textContent = String(Math.round(p * 100)).padStart(3, '0');
          if (p < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        this._t1 = setTimeout(() => { document.documentElement.style.overflow = ''; if (this._alive) this.setState({ booting: false }); }, 2350);
      }
      this._onScroll = () => {
        if (this._raf) return;
        this._raf = requestAnimationFrame(() => { this._raf = 0; clearTimeout(this._fb); this.sync(); });
        clearTimeout(this._fb);
        this._fb = setTimeout(() => { if (this._raf) { cancelAnimationFrame(this._raf); this._raf = 0; } this.sync(); }, 120);
      };
      window.addEventListener('scroll', this._onScroll, { passive: true });
      window.addEventListener('resize', this._onScroll);
      this._activeArea = -1;
      this.sync();
      this.playAll();
      this._unlock = () => { this.playAll(); };
      ['pointerdown', 'touchstart', 'keydown', 'wheel'].forEach((ev) => window.addEventListener(ev, this._unlock, { passive: true, capture: true }));
      this._onKey = (e) => { if (e.key === 'Escape' && this.state.menu) this.setMenu(false); };
      window.addEventListener('keydown', this._onKey);
      this._clock = setInterval(() => { if (this._alive) this.forceUpdate(); }, 60000);
      // HSK-PATCH 4b: gemerkte Karten-Einwilligung anwenden
      let mapOk = false; try { mapOk = localStorage.getItem('hsk.map.consent') === '1'; } catch (e) {}
      if (mapOk && document.querySelector('[data-if="mapOn"]')) this.setState({ mapOn: true });
      // HSK-PATCH 7: Tab im Hintergrund → Reel anhalten, kein Nachladen ins Leere
      this._onVis = () => { if (!this.reel) return; if (document.hidden) this.setReelPaused(true); else if ((this._heroP === undefined ? (window.scrollY || 0) < window.innerHeight : parseFloat(this._heroP) < 1) && !this.reel.userPaused) this.setReelPaused(false); };
      document.addEventListener('visibilitychange', this._onVis);
      this.bootReel();
    }
    skipIntroDelays() {
      document.querySelectorAll('[style*="animation"]').forEach((el) => {
        const d = parseFloat(el.style.animationDelay || '0');
        if (d >= 2) el.style.animationDelay = Math.max(0, d - 2.3).toFixed(2) + 's';
      });
    }
    bootReel() {
      if (!document.querySelector('[data-reel-layer]')) return; // HSK-PATCH 3b: Unterseiten haben kein Reel
      const base = 'assets/'; // HSK-PATCH 1: Clips aus dem Repo
      const clips = [['cine-rise', '08 / 10 — KATHEDRALE'], ['cine-descent', '01 / 10 — ABSTIEG'], ['cine-push', '02 / 10 — HALLE'], ['v-mirror', '03 / 10 — GERÄTE'], ['cine-glide', '04 / 10 — SPIEGELWAND'], ['cine-sled', '05 / 10 — SPRINTBAHN'], ['cine-orbit', '06 / 10 — PLATTFORM'], ['cine-plates', '07 / 10 — SCHEIBEN'], ['v-crane', '09 / 10 — WEITE'], ['v-kettle', '10 / 10 — KETTLEBELLS']];
      // HSK-PATCH 8: Hochkant-Clips auf dem Telefon
      const portrait = !!(window.matchMedia && window.matchMedia('(max-width: 900px) and (orientation: portrait)').matches);
      const mobileClips = [['m-racks', '01 / 04 — RACKS'], ['m-platform', '02 / 04 — PLATTFORM'], ['m-cardio', '03 / 04 — AUSDAUER'], ['m-sprint', '04 / 04 — SPRINTBAHN']];
      const list = portrait ? mobileClips : clips;
      this.reel = { base, clips: list, i: 0, layer: 0, hold: 4600, t0: performance.now(), timer: 0, fails: 0, paused: false, swapping: false };
      this.reel.portrait = portrait;
      const v0 = document.querySelector('[data-reel-layer="0"]');
      if (v0 && portrait && v0.dataset.posterMobile) v0.setAttribute('poster', v0.dataset.posterMobile);
      const lab0 = document.querySelector('[data-reel-label]'); if (lab0) lab0.textContent = list[0][1];
      // HSK-PATCH 3: Save-Data / 2G → das Posterbild bleibt, kein Videoabruf
      const conn = navigator.connection;
      if (conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ''))) {
        if (v0) { v0.removeAttribute('autoplay'); v0.preload = 'none'; }
        this.reel.paused = true; this.reel.saveData = true; return;
      }
      // Quelle erst setzen, wenn der Hero im Bild ist (sonst lädt ein Anker-Aufruf ins Leere);
      // setReelPaused(false) holt sie nach, sobald jemand hochscrollt
      // (der Sprung zum Anker passiert in Chromium erst nach DOMContentLoaded — der Hash zählt deshalb mit)
      const offscreen = (window.scrollY || 0) >= (window.innerHeight || 1) || (!!location.hash && location.hash !== '#top');
      if (v0 && !v0.getAttribute('src') && !offscreen) {
        v0.src = (portrait && v0.dataset.srcMobile) || v0.dataset.src;
        v0.muted = true; v0.loop = true; const pr = v0.play(); if (pr && pr.catch) pr.catch(() => {});
      }
      this.reelTick = () => {
        if (!this._alive) return;
        const r = this.reel;
        if (!r.paused) {
          const el = (performance.now() - r.t0) / 1000;
          const tc = this._tc || (this._tc = document.querySelector('[data-tc]')); // HSK-PATCH 20
          if (tc) { const h = Math.floor(el / 3600), m = Math.floor(el / 60) % 60, s = Math.floor(el) % 60, f = Math.floor((el % 1) * 25); tc.textContent = [h, m, s, f].map((n) => String(n).padStart(2, '0')).join(':'); }
          const prog = Math.min(1, (performance.now() - r.cutAt) / r.hold);
          (this._segs || (this._segs = document.querySelectorAll('[data-seg]'))).forEach((seg, k) => {
            const fill = seg.firstElementChild; if (!fill) return;
            const clipIdx = parseInt(r.clips[r.i][1], 10) - 1;
            fill.style.transform = k < clipIdx ? 'scaleX(1)' : (k === clipIdx ? 'scaleX(' + prog.toFixed(3) + ')' : 'scaleX(0)');
          });
        }
        this._reelRaf = requestAnimationFrame(this.reelTick);
      };
      this.reel.cutAt = performance.now();
      if (!this._mobile) this._reelRaf = requestAnimationFrame(this.reelTick); // HSK-PATCH 20b
      // HSK-PATCH 12
      this.reel.noCuts = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      if ((window.scrollY || 0) >= (window.innerHeight || 1) || (!!location.hash && location.hash !== '#top')) { this.setReelPaused(true); return; }
      if (!this.reel.noCuts) this.scheduleCut();
    }
    scheduleCut(delay) {
      const r = this.reel; if (!r) return;
      clearTimeout(r.timer);
      r.timer = setTimeout(() => this.cut(), delay == null ? r.hold : delay);
    }
    cut() {
      const r = this.reel; if (!r || !this._alive || r.paused || r.swapping) return;
      const next = (r.i + 1) % r.clips.length;
      const cur = document.querySelector('[data-reel-layer="' + r.layer + '"]');
      const nxt = document.querySelector('[data-reel-layer="' + (1 - r.layer) + '"]');
      if (!cur || !nxt) return;
      r.swapping = true;
      let done = false;
      const finish = (ok) => {
        if (done) return; done = true;
        nxt.removeEventListener('canplay', onReady); nxt.removeEventListener('error', onErr);
        r.swapping = false;
        if (!ok) { r.fails++; r.i = next; if (r.fails < r.clips.length) this.scheduleCut(0); return; }
        r.fails = 0;
        nxt.style.opacity = '1'; nxt.style.transform = 'scale(1)';
        cur.style.opacity = '0';
        const flash = document.querySelector('[data-flash]');
        if (flash) { flash.style.transition = 'none'; flash.style.opacity = '.55'; requestAnimationFrame(() => { flash.style.transition = 'opacity .45s ease'; flash.style.opacity = '0'; }); }
        const label = document.querySelector('[data-reel-label]'); if (label) label.textContent = r.clips[next][1];
        setTimeout(() => { if (!cur.paused) cur.pause(); cur.style.transform = 'scale(1.08)'; }, 800);
        r.i = next; r.layer = 1 - r.layer; r.cutAt = performance.now();
        this.scheduleCut();
      };
      const onReady = () => { const pr = nxt.play(); if (pr && pr.then) pr.then(() => finish(true)).catch(() => finish(false)); else finish(true); };
      const onErr = () => finish(false);
      nxt.addEventListener('canplay', onReady, { once: true });
      nxt.addEventListener('error', onErr, { once: true });
      nxt.muted = true; nxt.loop = true;
      nxt.preload = 'auto'; // HSK-PATCH 9
      nxt.src = r.base + r.clips[next][0] + '.mp4';
      nxt.load();
      setTimeout(() => { if (!done) finish(false); }, 9000);
    }
    toggleReel() {
      const r = this.reel; if (!r || r.saveData) return;
      r.userPaused = !r.userPaused;
      this.setReelPaused(r.userPaused || (window.scrollY || 0) >= (window.innerHeight || 1));
      document.documentElement.dataset.reel = r.userPaused ? 'paused' : 'playing';
      const b = document.querySelector('[data-reel-toggle]');
      if (b) {
        b.setAttribute('aria-pressed', r.userPaused ? 'true' : 'false');
        b.setAttribute('aria-label', r.userPaused ? 'Film abspielen' : 'Film anhalten');
        const t = b.querySelector('[data-reel-toggle-text]'); if (t) t.textContent = r.userPaused ? 'PAUSE' : 'REC';
      }
    }
    setReelPaused(paused) {
      const r = this.reel; if (!r || r.saveData || r.paused === paused) return; // HSK-PATCH 3c
      r.paused = paused;
      document.querySelectorAll('[data-reel-layer]').forEach((v, k) => {
        if (paused) { if (!v.paused) v.pause(); }
        else if (k === r.layer) {
          if (!v.getAttribute('src') && v.dataset.src) v.src = (r.portrait && v.dataset.srcMobile) || v.dataset.src; // HSK-PATCH 12b
          v.muted = true; v.loop = true; const pr = v.play(); if (pr && pr.catch) pr.catch(() => {});
        }
      });
      if (paused) clearTimeout(r.timer); else if (!r.noCuts) { r.cutAt = performance.now(); this.scheduleCut(); }
    }
    componentWillUnmount() {
      this._alive = false; clearTimeout(this._t1); clearInterval(this._clock);
      clearTimeout(this._fb); if (this.reel) clearTimeout(this.reel.timer); if (this._reelRaf) cancelAnimationFrame(this._reelRaf);
      window.removeEventListener('scroll', this._onScroll); window.removeEventListener('resize', this._onScroll); window.removeEventListener('keydown', this._onKey);
      ['pointerdown', 'touchstart', 'keydown', 'wheel'].forEach((ev) => window.removeEventListener(ev, this._unlock, true));
      document.documentElement.style.overflow = '';
    }
    playAll() {
      // HSK-PATCH 10: die Reel-Ebenen nur anstoßen, wenn das Reel läuft und es die aktive Ebene ist
      const r = this.reel;
      document.querySelectorAll('video[autoplay]').forEach((v) => {
        if (v.hasAttribute('data-reel-layer')) {
          if (!r || r.paused || r.userPaused || r.saveData || String(r.layer) !== v.getAttribute('data-reel-layer') || !v.getAttribute('src')) return;
        }
        v.muted = true; v.loop = true; const p = v.play(); if (p && p.catch) p.catch(() => {});
      });
    }
    setMenu(open) {
      // HSK-PATCH 6: Fokus wandert ins Menü und zurück, der Rest der Seite ist derweil inert
      const ae = document.activeElement;
      const wasInOverlay = !!(ae && ae.closest && ae.closest('[data-overlay]'));
      this.setState({ menu: open });
      document.documentElement.style.overflow = open ? 'hidden' : '';
      document.documentElement.dataset.menu = open ? 'open' : 'closed';
      const btn = document.querySelector('[data-burger]');
      if (btn) { btn.setAttribute('aria-expanded', open ? 'true' : 'false'); btn.setAttribute('aria-label', open ? 'Menü schließen' : 'Menü'); }
      document.querySelectorAll('main, footer, [data-mbar], [data-navlinks]').forEach((el) => { try { el.inert = open; } catch (e) {} });
      if (open) { const first = document.querySelector('[data-overlay] a'); if (first) first.focus(); }
      else if (wasInOverlay && btn) btn.focus();
    }
    // HSK-PATCH 15a: Knoten und Höhen einmal merken statt in jedem Bild neu suchen
    _q(s) { const c = this._qc || (this._qc = {}); return (s in c) ? c[s] : (c[s] = document.querySelector(s)); }
    _qa(s) { const c = this._qac || (this._qac = {}); return (s in c) ? c[s] : (c[s] = document.querySelectorAll(s)); }
    // HSK-PATCH 15b: Höhen hängen nur an der Bildschirmhöhe — nur dann neu messen
    _h(el, vh) { const c = this._hc || (this._hc = { vh: -1, m: new Map() });
      if (c.vh !== vh) { c.vh = vh; c.m = new Map(); }
      if (!c.m.has(el)) c.m.set(el, el.offsetHeight);
      return c.m.get(el); }
    sync() {
      const y = window.scrollY || 0, vh = window.innerHeight || 1;
      this._mobile = window.innerWidth <= 900;
      const jetzt = performance.now(); // HSK-PATCH 31
      if (!this._docH || this._docVh !== vh || jetzt - this._docAt > 500) {
        this._docH = document.documentElement.scrollHeight; this._docVh = vh; this._docAt = jetzt;
      }
      const total = Math.max(1, this._docH - vh);
      const prog = y / total;
      // HSK-PATCH 32: alle Messungen zuerst
      const hsec = this._q('[data-hero-sec]'), hpin = this._q('[data-hero-pin]');
      const hr = (hsec && hpin) ? hsec.getBoundingClientRect() : null;
      const asec = this._q('[data-areas]'), ar = asec ? asec.getBoundingClientRect() : null;
      const esec = this._q('[data-eq]'), er = esec ? esec.getBoundingClientRect() : null;
      const pxEls = this._qa('[data-px]'), pxOff = [];
      for (let k = 0; k < pxEls.length; k++) {
        const pr = pxEls[k].getBoundingClientRect();
        pxOff[k] = (pr.bottom < -200 || pr.top > vh + 200) ? null
          : ((pr.top + pr.height / 2) - vh / 2) * parseFloat(pxEls[k].dataset.px) / 100;
      }
      const scrl = this._q('[data-scrl]');
      if (scrl) { const s = 'SCRL ' + String(Math.round(prog * 100)).padStart(2, '0') + '%'; if (this._scrl !== s) { this._scrl = s; scrl.textContent = s; } } // HSK-PATCH 25
      const mbar = this._q('[data-mbar]');
      if (mbar) { const on = y > vh * 0.7; if (this._mbarOn !== on) { this._mbarOn = on; mbar.style.transform = on ? 'translate3d(0,0,0)' : 'translate3d(0,110%,0)'; mbar.style.transition = 'transform .5s cubic-bezier(.16,1,.3,1)'; } } // HSK-PATCH 25b
      const bar = this._q('[data-progress]');
      if (bar) { const t = 'scaleX(' + prog.toFixed(4) + ')'; if (this._bar !== t) { this._bar = t; bar.style.transform = t; } } // HSK-PATCH 25c
      let p = Math.min(1, Math.max(0, y / vh));
      if (hr) p = Math.min(1, Math.max(0, -hr.top / Math.max(1, hr.height - this._h(hpin, vh))));
      this.heroFx(p);
      const nav = this._q('[data-nav]');
      if (nav) { // HSK-PATCH 5
        const on = this._q('[data-hero-video]') ? p > 0.85 : y > 24;
        if (this._navOn !== on) {
          this._navOn = on;
          nav.style.background = on ? 'rgba(5,5,6,.72)' : 'transparent';
          nav.style.backdropFilter = on ? 'blur(14px)' : 'none';
          nav.style.webkitBackdropFilter = on ? 'blur(14px)' : 'none';
          nav.style.borderBottom = on ? '1px solid rgba(255,255,255,.08)' : '1px solid transparent';
        }
      }
      for (let k = 0; k < pxEls.length; k++) {
        if (pxOff[k] !== null) pxEls[k].style.transform = 'translate3d(0,' + pxOff[k].toFixed(1) + 'px,0)';
      }
      this.pinFx(vh, hr, ar); // HSK-PATCH 33
      this.areasFx(vh, ar);
      this.wipeFx(vh, er);
    }
    heroFx(p) {
      const schl = p + '|' + this._mobile; // HSK-PATCH 29
      if (this._heroP === schl) return;
      this._heroP = schl;
      const m = this._mobile;
      const q = m ? 1 - Math.pow(1 - Math.min(1, p / 0.42), 3) : 1 - Math.pow(1 - p, 3);
      const a = m ? 1 - Math.pow(1 - Math.min(1, Math.max(0, (p - 0.5) / 0.32)), 3) : Math.min(1, Math.max(0, (p - 0.45) * 2.2));
      const red = this._q('[data-red]');
      if (red) red.style.transform = 'translate3d(' + (-q * 104).toFixed(2) + '%,0,0)';
      const vid = this._q('[data-hero-video]');
      if (vid) vid.style.transform = 'scale(' + (1.12 - (m ? Math.min(1, p / 0.7) : q) * 0.1).toFixed(3) + ')';
      this.setReelPaused(p >= 1 || !!(this.reel && this.reel.userPaused)); // HSK-PATCH 13
      const scrim = this._q('[data-hero-scrim]');
      if (scrim) scrim.style.opacity = String(0.5 + (m ? Math.min(1, Math.max(0, (p - 0.35) / 0.5)) : q) * 0.5);
      const hud = this._q('[data-hero-hud]');
      if (hud && p > 0.02 && !hud._anim) { hud._anim = 1; hud.style.animation = 'none'; }
      if (hud) hud.style.opacity = String(Math.max(0, m ? 1 - p / 0.3 : 1 - p * 2.4));
      const after = this._q('[data-hero-after]');
      if (after) { after.style.opacity = String(a); after.style.transform = 'translate3d(0,' + ((1 - a) * 40).toFixed(1) + 'px,0)'; }
      const logo = this._q('[data-nav-logo]');
      if (logo) { const f = p > (m ? 0.25 : 0.5) ? 'none' : 'brightness(0) invert(1)'; if (this._logoF !== f) { this._logoF = f; logo.style.filter = f; } } // HSK-PATCH 29b
      this._overRed = p < (m ? 0.42 : 0.5);
    }
    pinFx(vh, hr, ar) {
      const groups = [['[data-hero-sec]', '[data-hero-pin]', 'top'], ['[data-areas]', '[data-areas-grid]', 'top'], ['[data-eq]', '[data-wipe]', 'bottom']];
      if (this._stickyBroken === undefined) { // HSK-PATCH 33b
        const paare = [[hr, this._q('[data-hero-pin]')], [ar, this._q('[data-areas-grid]')]];
        for (const pa of paare) {
          const s = pa[0], pin = pa[1];
          if (!s || !pin) continue;
          if (s.top < -40 && s.bottom > vh + 40) { this._stickyBroken = Math.abs(pin.getBoundingClientRect().top - s.top) < 2; break; }
        }
      }
      if (!this._stickyBroken) return;
      groups.forEach((g) => {
        const sec = this._q(g[0]), pin = this._q(g[1]);
        if (!sec || !pin) return;
        const s = sec.getBoundingClientRect(), c = pin.getBoundingClientRect(), prev = pin._pinOff || 0;
        let off;
        if (g[2] === 'top') off = Math.min(Math.max(0, -s.top), Math.max(0, s.height - c.height));
        else { const st = c.top - prev, sb = c.bottom - prev; off = Math.max(s.top - st, Math.min(0, vh - sb)); }
        pin._pinOff = off;
        pin.style.transform = 'translate3d(0,' + off.toFixed(1) + 'px,0)';
      });
    }
    areasFx(vh, rIn) {
      const sec = this._q('[data-areas]');
      if (!sec) return;
      const r = rIn || sec.getBoundingClientRect();
      // HSK-PATCH 11: außerhalb des Sichtfelds kein Bereichs-Video
      if (r.top > vh || r.bottom < (this._mobile ? vh + 1 : 0)) { // HSK-PATCH 39c
        if (this._activeArea !== -1) { this._activeArea = -1; this._qa('[data-area-media] video').forEach((v) => { if (!v.paused) v.pause(); }); }
        return;
      }
      const grid = this._q('[data-areas-grid]');
      const span = r.height - (grid ? this._h(grid, vh) : vh) - (this._mobile ? vh : 0); // HSK-PATCH 39
      const p = Math.min(0.999, Math.max(0, -r.top / Math.max(1, span)));
      const idx = Math.min(2, Math.floor(p * 3));
      if (idx === this._activeArea) return;
      this._activeArea = idx;
      const labels = ['03 / 10 — GERÄTE', '05 / 10 — SPRINTBAHN', '07 / 10 — AUSDAUER'];
      this._qa('[data-area-row]').forEach((row, i) => {
        const on = i === idx;
        const name = row.querySelector('[data-area-name]'), copy = row.querySelector('[data-area-copy]'), barEl = row.querySelector('[data-area-bar]');
        if (name) name.style.color = on ? '#F2EFEA' : '#5A5A62';
        if (copy) { copy.style.maxHeight = on ? '160px' : '0px'; copy.style.opacity = on ? '1' : '0'; copy.style.marginTop = on ? '14px' : '0px'; }
        if (barEl) barEl.style.transform = on ? 'scaleY(1)' : 'scaleY(0)';
      });
      this._qa('[data-area-media]').forEach((m, i) => {
        const on = i === idx;
        m.style.opacity = on ? '1' : '0';
        const v = m.querySelector('video');
        if (!v) return;
        if (on && !(this._mobile && this.reel && this.reel.userPaused)) { if (!v.getAttribute('src')) /* HSK-PATCH 41 */ v.src = (this._mobile && v.dataset.srcMobile) || v.dataset.src; /* HSK-PATCH 34 */ v.muted = true; v.loop = true; const pr = v.play(); if (pr && pr.catch) pr.catch(() => {}); v.style.opacity = '1'; }
        else if (!v.paused) { v.pause(); }
      });
      this._qa('[data-area-count]').forEach((c) => { c.textContent = '0' + (idx + 1) + ' / 03'; });
      const label = this._q('[data-area-label]'); if (label) label.textContent = labels[idx];
    }
    wipeFx(vh, rIn) {
      const sec = this._q('[data-eq]');
      const w = this._q('[data-wipe]');
      if (!sec || !w) return;
      const r = rIn || sec.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, 1 - (r.bottom - vh) / vh));
      const q = 1 - Math.pow(1 - p, 2);
      const wschl = p + '|' + this._mobile; // HSK-PATCH 30
      if (this._wipeP === wschl) return;
      this._wipeP = wschl;
      const words = w.querySelectorAll('[data-wipe-word]'), lab = w.querySelector('[data-wipe-label]'), sub = w.querySelector('[data-wipe-sub]'), t = w.querySelector('[data-wipe-title]');
      if (this._mobile) {
        w.style.clipPath = 'inset(0 ' + ((1 - q) * 100).toFixed(2) + '% 0 0)';
        if (t) t.style.transform = 'none';
        words.forEach((el, i) => { const k = Math.min(1, Math.max(0, (p - (0.28 + i * 0.07)) / 0.28)); const e = 1 - Math.pow(1 - k, 3); el.style.transform = 'translate3d(0,' + ((1 - e) * 110).toFixed(1) + '%,0)'; });
        if (lab) lab.style.opacity = String(Math.min(1, Math.max(0, (p - 0.35) / 0.25)));
        if (sub) { sub.style.opacity = String(Math.min(1, Math.max(0, (p - 0.58) / 0.2))); sub.style.pointerEvents = p > 0.72 ? '' : 'none'; } // HSK-PATCH 36 + HSK-PATCH 40
      } else {
        w.style.clipPath = 'inset(' + ((1 - q) * 100).toFixed(2) + '% 0 0 0)';
        if (t) t.style.transform = 'translate3d(0,' + ((1 - q) * 60).toFixed(1) + 'px,0)';
        words.forEach((el) => { el.style.transform = 'none'; });
        if (sub) sub.style.pointerEvents = ''; // HSK-PATCH 36b
        if (lab) lab.style.opacity = '1';
      }
    }
    renderVals() {
      // HSK-PATCH 14
      let h = new Date().getHours();
      try {
        // de-DE formatiert „12 Uhr" — deshalb formatToParts statt Number(format())
        const part = new Intl.DateTimeFormat('de-DE', { hour: 'numeric', hour12: false, timeZone: 'Europe/Berlin' }).formatToParts(new Date()).find((p) => p.type === 'hour');
        const bh = part ? parseInt(part.value, 10) : NaN;
        if (!isNaN(bh)) h = bh % 24;
      } catch (e) {}
      const open = h >= 6;
      return {
        booting: this.state.booting,
        menu: this.state.menu,
        mapOn: this.state.mapOn,
        mapOff: !this.state.mapOn,
        statusText: open ? 'JETZT GEÖFFNET · BIS 00:00 UHR' : 'GESCHLOSSEN · ÖFFNET 06:00 UHR', // HSK-PATCH 42
        navHover: (e) => {
          const el = e.currentTarget, red = document.querySelector('[data-red]');
          let onRed = false;
          if (this._overRed && red) {
            const a = el.getBoundingClientRect(), r = red.getBoundingClientRect();
            onRed = a.left < r.right - 4 && a.right > r.left + 4 && a.top < r.bottom - 4 && a.bottom > r.top + 4;
          }
          el.style.color = onRed ? '#050506' : '#E10600';
        },
        navOut: (e) => { e.currentTarget.style.color = '#F2EFEA'; },
        toggleMenu: () => this.setMenu(!this.state.menu),
        closeMenu: () => this.setMenu(false),
        loadMap: () => { try { localStorage.setItem('hsk.map.consent', '1'); } catch (e) {} this.setState({ mapOn: true }); const l = document.querySelector('[data-map-open]'); if (l) l.focus(); }, // HSK-PATCH 4
        goArea: (e) => {
          const i = parseInt(e.currentTarget.dataset.areaRow, 10);
          const sec = document.querySelector('[data-areas]');
          if (!sec) return;
          const vh = window.innerHeight, top = sec.getBoundingClientRect().top + window.scrollY;
          const span = sec.offsetHeight - vh * (window.innerWidth <= 900 ? 2 : 1); // HSK-PATCH 39b
          window.scrollTo({ top: top + span * (i / 3 + 0.08), behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); // HSK-PATCH 35
        },
        toggleFaq: (e) => {
          const head = e.currentTarget, body = head.nextElementSibling, icon = head.querySelector('[data-faq-icon]');
          const open = body.style.maxHeight && body.style.maxHeight !== '0px';
          document.querySelectorAll('[data-faq-body]').forEach((b) => { b.style.maxHeight = '0px'; });
          document.querySelectorAll('[data-faq-icon]').forEach((i) => { i.style.transform = 'rotate(0deg)'; });
          if (!open) { body.style.maxHeight = body.scrollHeight + 'px'; if (icon) icon.style.transform = 'rotate(45deg)'; }
        },
        eqEnter: (e) => {
          const v = e.currentTarget.querySelector('video');
          if (!v) return;
          if (!v.getAttribute('src')) v.src = (this._mobile && v.dataset.srcMobile) || v.dataset.src; // HSK-PATCH 22
          v.muted = true; v.loop = true; const pr = v.play(); if (pr && pr.catch) pr.catch(() => {});
          v.style.opacity = '1';
        },
        eqLeave: (e) => {
          const v = e.currentTarget.querySelector('video');
          if (!v) return;
          v.style.opacity = '0'; if (!v.paused) v.pause();
        }
      };
    }
  }

  /* ---------------------------------------------------------- Runtime-Shim */
  var app = new Component();

  function vals() { try { return app.renderVals() || {}; } catch (e) { return {}; } }

  /* Karte: der iframe trägt data-src und bekommt src erst, wenn sein Block
     sichtbar wird — also nach dem Klick (oder mit gemerkter Einwilligung).

     Darüber liegt EIN Link über die ganze Kartenfläche: er startet die Route
     zum Studio, in Apple Karten auf Apple-Geräten, sonst in Google Maps. Das
     iframe schluckt Klicks ohnehin; so ist die ganze Karte das Ziel statt einer
     Marke in der Ecke, und Googles eigener Knopf im iframe (oben links) ist
     abgedeckt statt doppelt belegt. Der sichtbare Chip sitzt IM Link — es gibt
     also genau ein Ziel, nicht zwei sich überlappende. */
  function armMap(block) {
    var frame = block.querySelector('[data-map-frame]');
    if (!frame) return;
    var wrap = frame.closest('[data-map-box]');
    if (!wrap || wrap.querySelector('[data-map-open]')) return;
    /* Erst Ladeanzeige, dann Karte und Marke gemeinsam. „load" meldet das
       iframe, sobald Google steht; die Kacheln kommen kurz danach einzeln als
       Quadrate herein — dieser Moment bleibt hinter der Ladeanzeige. */
    wrap.setAttribute('data-karte', 'laedt');
    frame.addEventListener('load', function () {
      if (!frame.getAttribute('src')) return;
      setTimeout(function () { wrap.setAttribute('data-karte', 'da'); }, 900);
    });
    if (!frame.getAttribute('src')) frame.setAttribute('src', frame.getAttribute('data-src'));
    var ziel = 'Strackestraße 22, 59929 Brilon';
    var apple = false;
    try { apple = /Apple/.test(navigator.vendor || ''); } catch (e) {}
    var a = document.createElement('a');
    a.setAttribute('data-map-open', '');
    a.href = apple ? 'https://maps.apple.com/?daddr=' + encodeURIComponent(ziel) + '&dirflg=d'
                   : 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(ziel);
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.setAttribute('aria-label', 'Route zum HSK Performance Center, ' + ziel + ', in der Karten-App öffnen');
    var chip = document.createElement('span');
    chip.setAttribute('data-map-chip', '');
    chip.appendChild(document.createTextNode('Route'));
    var arrow = document.createElement('span'); arrow.textContent = '↗'; arrow.setAttribute('aria-hidden', 'true');
    chip.appendChild(arrow);
    a.appendChild(chip);
    wrap.appendChild(a);
  }

  app.__render = function () {
    var v = vals();
    var ifs = document.querySelectorAll('[data-if]');
    for (var i = 0; i < ifs.length; i++) {
      var name = ifs[i].getAttribute('data-if');
      var on = (name in v) ? v[name] : app.state[name];
      ifs[i].style.display = on ? 'contents' : 'none';
      if (on && name === 'mapOn') armMap(ifs[i]);
    }
    var texts = document.querySelectorAll('[data-text]');
    for (var j = 0; j < texts.length; j++) {
      var t = v[texts[j].getAttribute('data-text')];
      if (t != null && texts[j].textContent !== String(t)) texts[j].textContent = String(t);
    }
  };

  /* onClick="{{ fn }}" aus dem Design → data-on-click="fn" → echter Listener.
     Die Handler entstehen in renderVals() als Closures; sie werden je Ereignis
     frisch geholt, damit sie immer den aktuellen Zustand sehen. */
  var lastPointer = 'mouse';
  window.addEventListener('pointerdown', function (e) { lastPointer = e.pointerType || 'mouse'; }, { capture: true, passive: true });

  /* Hover nur bei echter Maus. Medienabfragen taugen dafür nicht: Windows-Geräte
     mit Touchscreen melden in Chrome/Edge hover:none, auch wenn gerade die Maus
     benutzt wird — dort gab es gar keinen Hover-Effekt. Also zählt, was wirklich
     passiert: eine Mausbewegung schaltet <html data-maus> ein, ein Fingertipp
     wieder aus (sonst bliebe der Hover-Zustand nach dem Tipp stehen). Alle
     :hover-Regeln hängen an diesem Attribut. */
  /* Vorsicht, Scheinbewegung: WebKit auf dem iPhone schickt nach Tipp + Scrollen
     eine echte (isTrusted) pointermove vom Typ „mouse" — am Tippunkt oder am
     zuletzt angetippten Ziel, immer ohne Bewegung (movementX/Y 0). Die hätte den
     Hover eingeschaltet und die Füllung am getippten Button stehen lassen.
     Gemessen kommen alle Scheinbewegungen nach einer Berührung an EINER Stelle.
     Nach einer Berührung zählt deshalb nur, was eine echte Maus tut: sich messbar
     bewegen — oder, falls ein Browser keine Bewegungswerte liefert (WebKit meldet
     teils immer 0), eine zweite, andere Stelle erreichen. Nie der Tippunkt selbst.
     Ein Stift zählt, wenn er schwebt (buttons 0) — aufgesetzt ist er wie ein Finger. */
  /* Stellen werden in Bildschirmpunkten verglichen, nicht in Seitenkoordinaten:
     nach einem Zoom liegt derselbe Punkt auf dem Glas bei anderen clientX/Y — eine
     Scheinbewegung am selben Punkt sähe sonst wie eine zweite Stelle aus
     (Gegenprobe: Maßstab 1 → 0,325 machte aus 195,286 den Wert 600,880). */
  var htmlEl = document.documentElement, vv = window.visualViewport;
  var touched = false, tapX = -1e4, tapY = -1e4, seenX = null, seenY = null;
  var glas = function (e) {
    return vv ? [(e.clientX - vv.offsetLeft) * vv.scale, (e.clientY - vv.offsetTop) * vv.scale] : [e.clientX, e.clientY];
  };
  // Die Toleranz wächst mit dem Zoom: Browser runden Koordinaten auf ganze CSS-Pixel,
  // bei Maßstab 3 wandert derselbe Punkt so um bis zu 3 Bildschirmpunkte (gemessen).
  var near = function (p, x, y) {
    var t = vv ? Math.max(2, vv.scale + 1) : 2;
    return Math.abs(p[0] - x) < t && Math.abs(p[1] - y) < t;
  };
  window.addEventListener('pointermove', function (e) {
    if (htmlEl.hasAttribute('data-maus')) return;
    if (e.pointerType === 'pen' ? e.buttons !== 0 : e.pointerType !== 'mouse') return;
    if (touched) {
      var p = glas(e);
      if (near(p, tapX, tapY)) return;
      if (e.movementX === 0 && e.movementY === 0 && (seenX === null || near(p, seenX, seenY))) {
        seenX = p[0]; seenY = p[1];
        return;
      }
    }
    htmlEl.setAttribute('data-maus', '');
  }, { passive: true });
  window.addEventListener('pointerdown', function (e) {
    if (e.pointerType !== 'touch') return;
    touched = true; seenX = null; seenY = null;
    if (htmlEl.hasAttribute('data-maus')) htmlEl.removeAttribute('data-maus');
  }, { capture: true, passive: true });
  window.addEventListener('pointerup', function (e) {
    if (e.pointerType !== 'touch') return;
    var p = glas(e); tapX = p[0]; tapY = p[1];
  }, { capture: true, passive: true });

  function wire() {
    var all = document.querySelectorAll('*');
    for (var i = 0; i < all.length; i++) {
      var el = all[i], attrs = el.attributes;
      for (var k = 0; k < attrs.length; k++) {
        var n = attrs[k].name;
        if (n.indexOf('data-on-') !== 0) continue;
        (function (el, ev, fn) {
          el.addEventListener(ev, function (e) {
            // Auf Touch feuern pointerenter und pointerleave beide beim Tippen —
            // der Clip wäre an und wieder aus, bevor man ihn sieht. Dort
            // schaltet stattdessen der Tipp um (click, unten).
            if ((ev === 'pointerenter' || ev === 'pointerleave') && e.pointerType === 'touch') return;
            var h = vals()[fn]; if (typeof h === 'function') h(e);
          });
          if (ev === 'pointerenter' && fn === 'eqEnter') {
            el.addEventListener('click', function (e) {
              if (lastPointer !== 'touch') return;
              if (e.target.closest && e.target.closest('a')) return;
              var v = el.querySelector('video');
              var h = vals()[v && v.style.opacity === '1' ? 'eqLeave' : 'eqEnter'];
              if (typeof h === 'function') h({ currentTarget: el });
            });
          }
          // Tastatur: klickbare <div>s (FAQ, Bereiche) reagieren auf Enter/Leertaste
          if (ev === 'click' && el.getAttribute('role') === 'button') {
            el.addEventListener('keydown', function (e) {
              if (e.key !== 'Enter' && e.key !== ' ') return;
              e.preventDefault(); el.click();
            });
          }
        })(el, n.slice(8), attrs[k].value);
      }
    }
    // FAQ: aria-expanded am Knopf und aria-hidden am Text folgen dem sichtbaren Zustand
    document.addEventListener('click', function () {
      var heads = document.querySelectorAll('[data-faq-head]');
      for (var i = 0; i < heads.length; i++) {
        var body = heads[i].nextElementSibling, btn = heads[i].querySelector('[data-faq-btn]');
        var open = !!(body && body.style.maxHeight && body.style.maxHeight !== '0px');
        if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (body) body.setAttribute('aria-hidden', open ? 'false' : 'true');
      }
    });
    // Hero-HUD: REC-Knopf hält Film und Laufschriften an
    var tg = document.querySelector('[data-reel-toggle]');
    if (tg) tg.addEventListener('click', function () { if (app.toggleReel) app.toggleReel(); });
  }

  /* Formular („Mitglied werden"): die Seite ist statisch, es gibt keinen
     Server. Die Anfrage wird als fertiger E-Mail-Entwurf an das Mailprogramm
     des Besuchers übergeben; derselbe Entwurf bleibt als Button auf dem
     Bestätigungsfeld, damit ein fehlendes Mailprogramm keine Sackgasse ist.
     Nichts wird gespeichert, nichts wird an Dritte gesendet. */
  var FORM_MODE = "mailto";
  var WOMIT = {"ruecken":"Rücken & Haltung","abnehmen":"Abnehmen","kraft":"Kraft aufbauen","wieder":"Wieder einsteigen"};
  var MAIL_TO = 'sb@hsk.fitness';

  function draft(form) {
    var d = new FormData(form);
    var get = function (k) { return (d.get(k) || '').toString().trim(); };
    var ziel = get('ziel') || 'Probetraining';
    var body = [
      'Name:      ' + get('name'),
      'E-Mail:    ' + get('email'),
      'Telefon:   ' + (get('tel') || '—'),
      'Anliegen:  ' + ziel,
      '',
      'Nachricht:',
      get('msg') || '—'
    ].join('\r\n');
    return 'mailto:' + MAIL_TO +
      '?subject=' + encodeURIComponent('Anfrage über die Website — ' + ziel) +
      '&body=' + encodeURIComponent(body);
  }

  function bootForm() {
    var form = document.querySelector('[data-form]');
    if (!form) return;
    app.state.sent = false; app.state.notSent = true;
    // ?ziel=zweijahre|einjahr|monat|coaching|partner|probetraining wählt das Anliegen vor
    try {
      var want = new URLSearchParams(location.search).get('ziel');
      var sel = form.querySelector('[data-ziel]');
      if (want && sel) {
        for (var i = 0; i < sel.options.length; i++) {
          if (sel.options[i].getAttribute('data-key') === want) { sel.selectedIndex = i; break; }
        }
      }
    } catch (e) {}
    // Angekreuztes von neu-hier.html (#womit=ruecken,kraft). Steht bewusst hinter der
    // Raute, so geht es an keinen Server. Übernommen werden nur bekannte Kürzel.
    var msg = form.elements.msg, wahl = /^#womit=([a-z,]{1,60})$/.exec(location.hash);
    if (msg && !msg.value && wahl) {
      var worte = wahl[1].split(',').filter(function (k, i, a) { return Object.prototype.hasOwnProperty.call(WOMIT, k) && a.indexOf(k) === i; })
        .map(function (k) { return WOMIT[k]; });
      if (worte.length) msg.value = 'Anfangen möchte ich mit: ' + worte.join(', ') + '.';
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (typeof form.reportValidity === 'function' && !form.reportValidity()) return;
      if (FORM_MODE !== 'mailto') { app.setState({ sent: true, notSent: false }); return; }
      var url;
      try { url = draft(form); } catch (err) { return; }
      var link = document.querySelector('[data-sent-mail]');
      if (link) link.setAttribute('href', url);
      app.setState({ sent: true, notSent: false });
      var panel = document.querySelector('[data-if="sent"]');
      var box = panel && panel.firstElementChild;
      if (box) {
        // Statusmeldung für Hilfstechnik + Fokus, der sonst mit dem Formular verschwände
        box.setAttribute('role', 'status'); box.setAttribute('tabindex', '-1');
        try { box.focus({ preventScroll: true }); } catch (err) {}
        if (box.scrollIntoView) box.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      }
      // dem Bestätigungsfeld einen Moment zum Zeichnen lassen, bevor das
      // Mailprogramm den Fokus nimmt
      setTimeout(function () { try { window.location.href = url; } catch (err) {} }, 350);
    });
  }

  /* Kopfleiste über der hellen Sektion „Neu hier?" deckend schalten */
  function hellWaechter() {
    var hell = document.getElementById('einstieg');
    if (!hell || !window.IntersectionObserver) return;
    new IntersectionObserver(function (e) {
      document.documentElement.toggleAttribute('data-hell', e[e.length - 1].isIntersecting);
    }, { rootMargin: '0px 0px -80% 0px' }).observe(hell); // 20 % sind auch im niedrigsten Fenster mehr als die Leiste
  }

  /* Die drei Preise stehen auf dem roten Vorhang. Wer sie mit der Tastatur
     ansteuert, bevor der Vorhang offen ist, bekäme einen unsichtbaren Fokus —
     dann rollt die Seite so weit, dass er ganz offen steht. */
  function vorhangFokus() {
    var eq = document.querySelector('[data-eq]'), w = document.querySelector('[data-wipe-preise]');
    if (!eq || !w) return;
    w.addEventListener('focusin', function () {
      var rest = eq.getBoundingClientRect().bottom - window.innerHeight;
      if (rest > 1) window.scrollBy(0, rest);
    });
    // Am Handy liegt der Vorhang über den drei Bereichen. Wer mit der Tastatur zurückgeht,
    // hätte den Fokus dahinter — dann rollt die Seite vor den Beginn des Vorhangs.
    var bereiche = document.querySelector('[data-areas]');
    if (bereiche) bereiche.addEventListener('focusin', function (e) {
      var zu = 2 * window.innerHeight - eq.getBoundingClientRect().bottom;
      if (window.innerWidth <= 900 && zu > 0 && e.target.matches(':focus-visible')) window.scrollBy(0, -zu);
    });
  }

  /* Untere Leiste am Handy: Im Schlussband stehen dieselben zwei Wege noch einmal, dort und
     im Fuß fährt sie weg (html[data-ende], site.css „Handy schlank"). */
  function leisteAmEnde() {
    var los = document.getElementById('loslegen'), fuss = document.querySelector('footer');
    if (!los || !fuss || !window.IntersectionObserver) return;
    var da = [false, false];
    var io = new IntersectionObserver(function (e) {
      e.forEach(function (x) { da[x.target === los ? 0 : 1] = x.isIntersecting; });
      document.documentElement.toggleAttribute('data-ende', da[0] || da[1]);
    }, { rootMargin: '0px 0px -100px 0px' });
    io.observe(los); io.observe(fuss);
  }

  /* Dunkler Film im Kopf der Unterseiten. Läuft nur im Bild und im sichtbaren Tab. Bei
     reduzierter Bewegung, Datensparen oder 2G steht das Bild, der Knopf startet ihn trotzdem. */
  function kopfFilm() {
    var f = document.querySelector('[data-kopf-film]'), v = f && f.querySelector('video'), k = document.querySelector('[data-kopf-pause]');
    if (!v || !k || !window.IntersectionObserver) return;
    var netz = navigator.connection || {};
    var will = !netz.saveData && !/(^|-)2g$/.test(netz.effectiveType || '') && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var imBild = false;
    function los() {
      if (!will || !imBild || document.hidden) { v.pause(); return; }
      if (!v.getAttribute('src')) { v.muted = true; v.src = (window.innerWidth <= 900 && v.dataset.srcMobile) || v.dataset.src; }
      if (v.error) v.load(); // nach einem Verbindungsabriss neu versuchen
      var p = v.play();
      if (p && p.catch) p.catch(function () {}); // Stromsparmodus am iPhone: Bild bleibt, Knopf zeigt „abspielen"
    }
    function knopf() {
      k.toggleAttribute('data-steht', v.paused);
      k.setAttribute('aria-label', v.paused ? 'Hintergrundfilm abspielen' : 'Hintergrundfilm anhalten');
    }
    ['play', 'pause'].forEach(function (n) { v.addEventListener(n, knopf); });
    v.addEventListener('playing', function () { f.setAttribute('data-laeuft', ''); });
    k.addEventListener('click', function () { will = v.paused; los(); });
    document.addEventListener('visibilitychange', los);
    window.addEventListener('pageshow', los);
    var start = function () {
      knopf();
      k.hidden = false; // vorher könnte er noch nichts bewirken
      new IntersectionObserver(function (e) { imBild = e[e.length - 1].isIntersecting; los(); }).observe(f);
    };
    // Erst die Seite, dann der Film
    if (document.readyState === 'complete') setTimeout(start, 300);
    else window.addEventListener('load', function () { setTimeout(start, 300); });
  }

  /* Menü schließen, wenn man die Seite verlässt (sonst steht es nach „Zurück"
     offen über der Seite) oder das Gerät so breit dreht, dass es keinen
     Schließen-Knopf mehr gibt. */
  function menueWaechter() {
    function zu() { if (app.state.menu) app.setMenu(false); }
    window.addEventListener('pagehide', zu);
    window.addEventListener('resize', function () { if (window.innerWidth > 900) zu(); });
  }

  /* „Neu hier?": ein roter Stift, ein Zeichen nach dem anderen, zügig genug, dass man
     auch beim Weiterscrollen noch etwas davon sieht (ganze Folge rund 2 s). Er unterstreicht
     „fertig", zeichnet eine Hantel, hakt die drei Schritte ab (jeder Haken legt eine
     Scheibe auf) und kreist „dir." ein. Versteckt wird nie Text, nur die Striche, und
     auch die erst, wenn hier alles bereit ist: ohne Skript und bei reduzierter
     Bewegung stehen sie fertig da. */
  function stift() {
    var plan = document.getElementById('einstieg');
    if (!plan) return;
    var DAUER = { hin: 340, her: 300, stange: 380, ring: 120, haken: 300, scheibe: 240, kreis: 850 };
    var alle = function (wahl, wo) { return Array.prototype.slice.call((wo || plan).querySelectorAll(wahl)); };
    var bewegt = !window.matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window;
    var warten = [], schreibt = false;

    // Was zu einem Zeichen gehört, in Reihenfolge. Die Scheiben gehören zu den Haken.
    var marken = alle('[data-marke]').map(function (el, i) {
      var zuege = alle('[data-zug]:not([data-scheibe])', el);
      // Die Hantel ragt absichtlich aus dem Bild und wäre nie zu 60 % sichtbar: ihr Ring zählt
      return { el: el, blick: el.querySelector('[data-zug="ring"]') || el, nr: i, zuege: zuege, dran: !bewegt };
    });
    var schritte = marken.filter(function (m) { return m.el.hasAttribute('data-kasten'); });
    schritte.forEach(function (m, i) {
      m.li = m.el.parentNode;
      m.zuege = m.zuege.concat(alle('[data-scheibe="' + (i + 1) + '"]'));
    });

    function zeichne(m) {
      var t = 0;
      m.dran = true;
      m.zuege.forEach(function (zug) {
        var art = zug.getAttribute('data-zug');
        if (t) setTimeout(function () { if (!m.weg) zug.setAttribute('data-da', ''); }, t);
        else zug.setAttribute('data-da', '');
        t += m.li ? 120 : DAUER[art]; // die Scheibe fällt fast mit dem Haken
      });
      return t;
    }
    function weiter() {
      if (schreibt) return;
      while (warten.length) {
        var m = warten.shift(), ort = m.el.getBoundingClientRect();
        if (m.dran) continue;
        if (ort.bottom > 72 && ort.top < window.innerHeight) { // 72: Kopfleiste
          schreibt = true;
          var dauer = zeichne(m);
          setTimeout(function () { schreibt = false; weiter(); }, m.li ? 320 : warten.length ? dauer * 0.6 : dauer);
          return;
        }
        // schon vorbeigescrollt: fertig hinstellen, niemand wartet darauf
        m.zuege.forEach(function (zug) { zug.setAttribute('data-sofort', ''); });
        zeichne(m);
      }
    }

    // Antippen nimmt Haken und Scheibe weg, nochmal antippen zeichnet beides neu.
    // Reine Spielerei ohne Inhalt, deshalb kein Bedienelement für Vorleseprogramme.
    schritte.forEach(function (m) {
      // schnelles Klicken soll umschalten, nicht das Wort markieren
      m.li.addEventListener('mousedown', function (e) { if (e.detail > 1) e.preventDefault(); });
      m.li.addEventListener('click', function (e) {
        if (e.target.closest('a') || String(window.getSelection())) return;
        if (!m.dran) { zeichne(m); return; }
        m.weg = !m.weg;
        m.li.toggleAttribute('data-weg', m.weg);
        m.zuege.forEach(function (zug) {
          zug.removeAttribute('data-sofort');
          zug.toggleAttribute('data-weg', m.weg);
          if (!m.weg) zug.removeAttribute('data-da');
        });
        if (m.weg) return;
        neuerHaken(m.zuege[0]);
        m.el.getBoundingClientRect();
        zeichne(m);
      });
    });
    // Von Hand sieht kein Haken aus wie der letzte
    function neuerHaken(zug) {
      var use = zug.querySelector('use'), nr = Number(use.getAttribute('href').slice(-1));
      use.setAttribute('href', '#stift-haken-' + (nr % 3 + 1));
    }

    // neu-hier.html: Angekreuztes reist als Kürzel mit zum Formular
    var felder = alle('[data-ein-wahl] input'), hinweis = plan.querySelector('[data-ein-hinweis]');
    if (felder.length) {
      // jeder Weg zum Formular nimmt die Auswahl mit, auch Kopfleiste und untere Leiste
      var wege = Array.prototype.map.call(document.querySelectorAll('a[href^="mitglied-werden.html"]'), function (a) {
        return { a: a, ziel: a.getAttribute('href') };
      });
      var uebernehmen = function () {
        var k = felder.filter(function (f) { return f.checked; }).map(function (f) { return f.value; });
        wege.forEach(function (w) { w.a.setAttribute('href', w.ziel + (k.length ? '#womit=' + k.join(',') : '')); });
      };
      felder.forEach(function (f) { f.addEventListener('change', uebernehmen); });
      window.addEventListener('pageshow', uebernehmen); // nach „Zurück" sind die Kreuze noch da
      uebernehmen();
      if (hinweis) hinweis.hidden = false;
    }

    plan.setAttribute('data-stift', bewegt ? 'wartet' : 'fertig');
    if (!bewegt) return;
    var waechter = new IntersectionObserver(function (treffer) {
      treffer.forEach(function (t) {
        var foto = t.target.hasAttribute('data-latzug');
        if (!t.isIntersecting || (!foto && t.intersectionRatio < 0.6)) return;
        waechter.unobserve(t.target);
        if (foto) { t.target.setAttribute('data-da', ''); return; }
        marken.forEach(function (m) { if (m.blick === t.target && !m.dran) warten.push(m); });
      });
      warten.sort(function (a, b) { return a.nr - b.nr; });
      setTimeout(weiter, 160);
    }, { threshold: [0.25, 0.6], rootMargin: '0px 0px -12% 0px' });
    // Auf neu-hier.html fährt erst die Überschrift ein, dann kommt der Stift
    setTimeout(function () {
      marken.forEach(function (m) { waechter.observe(m.blick); });
      alle('[data-latzug]').forEach(function (f) { waechter.observe(f); });
    }, document.body.hasAttribute('data-sub') ? 900 : 0);
  }

  function boot() {
    menueWaechter();
    hellWaechter();
    vorhangFokus();
    leisteAmEnde();
    kopfFilm();
    wire();
    bootForm();
    app.__render();
    app.componentDidMount();
    // Zierde zuletzt: geht hier etwas schief, stehen die Striche fertig da und alles andere läuft
    try { stift(); } catch (e) { document.querySelectorAll('[data-stift]').forEach(function (s) { s.setAttribute('data-stift', 'fertig'); }); }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.HSK = app;
})();
