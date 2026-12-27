/* „Derselbe Dienstag": dranbleiben, und der Tag verändert sich.
   Tippen schaltet zum nächsten Zeitpunkt. Wer hält, zählt die Wochen langsam durch, nach einer
   kurzen Lesepause auch über mehrere Zeitpunkte. Angefangenes läuft nach dem Loslassen zu Ende
   oder zurück, es bleibt nie eine Scheibe auf halbem Weg stehen. */
(function () {
  'use strict';
  var s = document.getElementById('dienstag');
  if (!s) return;
  // Bis 500 ms gilt ein Druck als Tippen. Bewegt wird erst nach 120 ms, sonst zuckt es beim Scrollen.
  var WOCHEN = [0, 4, 12, 52], HALTEN = [1500, 1500, 2400], TIPPEN = [600, 800, 1500], TIPP = 500, ANLAUF = 120, LESEN = 900, RUHE = 900;
  var eins = function (w) { return s.querySelector(w); }, alle = function (w) { return Array.prototype.slice.call(s.querySelectorAll(w)); };
  var knopf = eins('[data-di-halten]'), los = eins('[data-di-los]'), zug = eins('[data-di-zug]'), klein = knopf.querySelector('small');
  var leiste = eins('[data-di-stopps]'), woche = eins('[data-di-woche]');
  var stopps = alle('[data-di-stopps] input'), saetze = alle('[data-s]'), ansage = eins('[data-di-ansage]');
  var ruhig = window.matchMedia('(prefers-reduced-motion: reduce)');
  var seiten = alle('[data-di-seite]').map(function (e) { return Array.prototype.slice.call(e.children); });
  var drauf = 0, stufe = 0, p = 0, laeuft = false, vonSelbst = false, unten = 0, tipp = false, zuletzt = 0, tausch = 0, warte = 0, gerollt = -999;
  var sichtbar = !('IntersectionObserver' in window), offen = false, neu = true;

  // Eine Scheibe je Seite für vier Wochen. Beim Zählen hängt sie direkt an der Woche, sonst
  // laufen sie nacheinander auf (oder von außen nach innen wieder herunter).
  function scheiben(woche, nacheinander) {
    var voll = Math.floor(woche / 4 + 1e-6), spaet = 0;
    seiten.forEach(function (reihe) {
      reihe.forEach(function (e, i) {
        var f = Math.max(0, Math.min(1, woche / 4 - i)), d = nacheinander ? Math.max(0, voll > drauf ? (i - drauf) * 70 : (drauf - 1 - i) * 26) : 0;
        if (f > 0 && f < 1) f = 1 - (1 - f) * (1 - f);
        if (i < Math.max(voll, drauf)) spaet = Math.max(spaet, d);
        f = f.toFixed(3); // nur anfassen, was sich bewegt: sonst rechnet der Browser bei jedem Bild alle 26 neu
        if (e.f !== f) { e.f = f; if (nacheinander) e.style.setProperty('--d', d + 'ms'); e.style.setProperty('--f', f); }
      });
    });
    zug.style.setProperty('--heb', (voll > drauf && nacheinander ? spaet + 260 : 60) + 'ms');
    drauf = voll;
  }
  // Auflegen und Abheben warten, bis die Hantel im Bild ist: Auf kleinen Bildschirmen liegt sie
  // unter dem Rand, wenn man oben einen Zeitpunkt antippt.
  function lade(jetzt) {
    offen = !jetzt && !sichtbar && !ruhig.matches && WOCHEN[stufe] > drauf * 4;
    if (offen) return;
    scheiben(WOCHEN[stufe], true);
    if (stufe === 3) zug.setAttribute('data-oben', ''); else zug.removeAttribute('data-oben');
  }
  function beschrifte() {
    var t = laeuft ? 'Woche ' + Math.max(1, Math.round(WOCHEN[stufe] + (WOCHEN[stufe + 1] - WOCHEN[stufe]) * p))
      : neu && !ruhig.matches ? 'gedrückt halten' : 'bis Woche ' + WOCHEN[stufe + 1];
    if (klein.textContent === t) return;
    klein.textContent = t;
    if (laeuft) woche.textContent = t; // steht am Handy noch einmal im Bild: Auf dem Knopf liegt der Daumen
  }
  function sage(n) {
    setTimeout(function () {
      if (stufe !== n) return;
      ansage.textContent = [eins('h2').firstChild.textContent.trim(), eins('[data-di-wann] [data-s="' + n + '"]').textContent]
        .concat(alle(':is([data-di-zahl],[data-di-satzfeld]) [data-s="' + n + '"]').filter(function (e) { return e.getClientRects().length; }).map(function (e) { return e.textContent; })).join(' ');
    }, n === 3 ? RUHE + 200 : 0); // am Ende erst nach dem Tausch, sonst schneidet der neue Fokus die Ansage ab
  }
  function setze(n, still, jetzt) {
    clearTimeout(warte);
    stufe = n; p = 0; laeuft = vonSelbst = false; if (n) neu = false;
    s.setAttribute('data-stufe', n);
    saetze.forEach(function (e) { var i = Number(e.getAttribute('data-s')); e.setAttribute('data-ist', i === n ? 'da' : i < n ? 'vorbei' : 'kommt'); });
    stopps.forEach(function (r) { r.checked = Number(r.value) === n; });
    zug.removeAttribute('data-di-zieht'); s.removeAttribute('data-zaehlt'); zug.style.removeProperty('--p'); leiste.style.removeProperty('--p');
    lade(jetzt);
    if (!still) sage(n);
    if (n < 3) { clearTimeout(tausch); beschrifte(); zeige(false); }
  }
  function zeige(fertig) {
    var fokus = document.activeElement === knopf || document.activeElement === los;
    if (los.hidden === !fertig) return;
    los.hidden = !fertig; knopf.hidden = fertig;
    if (fokus) (fertig ? los : knopf).focus({ preventScroll: true });
  }
  // Knopf und Link liegen an derselben Stelle. Getauscht wird erst nach einer Pause ohne
  // Tippen, sonst landet ungeduldiges Weitertippen auf der Anmeldeseite.
  function tausche() {
    clearTimeout(tausch);
    tausch = setTimeout(function () { if (stufe === 3 && !unten) zeige(true); }, RUHE);
  }
  function fertig() { klein.textContent = 'geschafft'; tausche(); }
  function bild(t) {
    if (!laeuft) return;
    p = Math.min(1, p + Math.max(0, Math.min(120, t - zuletzt)) / (vonSelbst ? TIPPEN : HALTEN)[stufe]); zuletzt = t;
    zug.style.setProperty('--p', p.toFixed(3)); leiste.style.setProperty('--p', p.toFixed(3));
    scheiben(WOCHEN[stufe] + (WOCHEN[stufe + 1] - WOCHEN[stufe]) * p);
    beschrifte();
    if (p < 1) { requestAnimationFrame(bild); return; }
    if (navigator.vibrate) navigator.vibrate(18);
    setze(stufe + 1, false, true);
    if (stufe === 3) fertig();
    else if (unten) warte = setTimeout(start, LESEN); // der Finger liegt noch: kurz lesen lassen, dann weiter
  }
  function start() {
    if (stufe > 2) { tausche(); return; }
    if (laeuft) return;
    if (ruhig.matches) { setze(stufe + 1); if (stufe === 3) fertig(); return; }
    zug.setAttribute('data-di-zieht', ''); s.setAttribute('data-zaehlt', ''); laeuft = true; zuletzt = performance.now(); requestAnimationFrame(bild);
  }
  function zurueck() { if (laeuft && !vonSelbst) setze(stufe, true, true); }

  knopf.addEventListener('pointerdown', function (e) {
    clearTimeout(tausch); tipp = false;
    if (e.button || !e.isPrimary || ruhig.matches) return;
    // die Seite rollt noch: Der Finger will sie nur anhalten, auch wenn er liegen bleibt
    if (e.pointerType !== 'mouse' && performance.now() - gerollt < 150) { tipp = true; return; }
    unten = performance.now(); zug.removeAttribute('data-wink'); zug.setAttribute('data-gedrueckt', '');
    clearTimeout(warte);
    if (!laeuft && stufe < 3) warte = setTimeout(start, ANLAUF);
  });
  function ende(e) {
    var seit = unten; unten = 0;
    if (stufe === 3 && los.hidden) tausche();
    if (!seit) return;
    clearTimeout(warte); zug.removeAttribute('data-gedrueckt');
    if (e.type !== 'pointerup') { zurueck(); return; }
    // Ob es ein Tipp war, entscheidet der Browser mit „click": Hält jemand nur die rollende
    // Seite an, kommt keiner, und was schon angefangen hat, läuft zurück.
    if (performance.now() - seit < TIPP) { tipp = true; warte = setTimeout(function () { tipp = false; zurueck(); }, 150); }
    else if (p >= .25) vonSelbst = laeuft;
    else zurueck();
  }
  window.addEventListener('pointerup', ende);
  window.addEventListener('pointercancel', ende);
  window.addEventListener('blur', ende);
  window.addEventListener('scroll', function () { gerollt = performance.now(); }, { passive: true });
  // Wer schon hält, scrollt nicht mehr: sonst bricht ein leicht verrutschter Daumen das Zählen ab
  knopf.addEventListener('touchmove', function (e) { if (unten && e.cancelable && performance.now() - unten > TIPP) e.preventDefault(); }, { passive: false });
  knopf.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  knopf.addEventListener('keydown', function (e) { if (e.repeat && e.key === 'Enter') e.preventDefault(); });
  // Tastatur und Vorleseprogramme lösen nur „click" aus (detail 0)
  knopf.addEventListener('click', function (e) {
    if (!tipp && e.detail && !ruhig.matches) return;
    tipp = false; clearTimeout(warte); start(); vonSelbst = laeuft;
  });
  stopps.forEach(function (r) {
    r.autocomplete = 'off'; // sonst stellt Chrome beim Zurückgehen den alten Punkt wieder her, nicht aber den Tag
    r.addEventListener('change', function () { setze(Number(r.value)); if (stufe === 3) zeige(true); });
  });

  setze(0, true);
  if (sichtbar) return;
  // unten liegt am Handy die feste Leiste: erst zählen und winken, wenn die Hantel darüber zu sehen ist
  new IntersectionObserver(function (t) {
    sichtbar = t[t.length - 1].isIntersecting;
    if (!sichtbar) return;
    if (offen) lade();
    if (!stufe && !laeuft && neu && !ruhig.matches) zug.setAttribute('data-wink', '');
  }, { threshold: .6, rootMargin: window.matchMedia('(max-width: 900px)').matches ? '0px 0px -60px 0px' : '0px' }).observe(zug);
})();
