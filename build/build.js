/* HSK Performance Center — Build (v2, „Redesign").
   Baut aus dem Claude-Design-Original (src/HSK Performance Center.dc.html) die
   deploybare Site: Startseite 1:1, dazu die im Design verlinkten Unterseiten,
   die Rechtsseiten und die statischen Nebendateien. Reines Node, keine
   Abhängigkeiten. Jeder Eingriff in den Design-Quelltext ist an einem exakten
   String verankert (must) — ändert sich das Original, bricht der Build laut ab. */
'use strict';
const fs = require('fs');
const path = require('path');

const SRC = path.resolve(__dirname, '..', 'src');
const OUT = path.resolve(__dirname, '..');
const fail = (m) => { console.error('BUILD FAIL: ' + m); process.exit(1); };
const must = (cond, m) => { if (!cond) fail(m); };

// Ohne Zieladresse gäbe es auslieferfähige Dateien mit falschem canonical/og:url —
// lieber laut scheitern als still eine Platzhalter-Adresse einbauen.
must(process.env.HSK_CANONICAL, 'HSK_CANONICAL fehlt (z. B. https://chaos20140.github.io/hsk-performance-center/)');
const CANONICAL = process.env.HSK_CANONICAL.replace(/\/?$/, '/');
must(/^https:\/\/[^/]+\//.test(CANONICAL), 'HSK_CANONICAL muss eine https-Adresse sein');
const ORIGIN = new URL(CANONICAL).origin;
const BASE = new URL(CANONICAL).pathname;            // z. B. /hsk-performance-center/
const FORM_MODE = process.env.HSK_FORM_MODE || 'mailto';
must(FORM_MODE === 'mailto' || FORM_MODE === 'demo', 'HSK_FORM_MODE muss mailto oder demo sein, nicht ' + FORM_MODE);
/* Eine Quelle für den Standort: strukturierte Daten, Kartenmitte und Route.
   Die Kartenmitte IST die Marke — weichen die Werte auseinander, zeigt der rote
   Punkt auf die falsche Stelle. */
const GEO = { lat: 51.3947, lng: 8.5647, adresse: 'Strackestraße 22, 59929 Brilon' };
const read = (p) => fs.readFileSync(p, 'utf8');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const count = (re, s) => (s.match(re) || []).length;
const TEXTE = require('./texte.js');
const BIO = JSON.parse(read(path.join(__dirname, 'biografie.json')));

/* ------------------------------------------------------------ transforms */

function stripOmelette(html) {
  // Die Vorschau von Claude Design spritzt beim Ansehen ein Stück Technik ein;
  // über die API kommt die Datei ohne. Beides ist in Ordnung — verlangt wird
  // nur, dass hinterher nichts davon übrig ist.
  html = html.replace(/<style data-omelette-injected>[\s\S]*?<\/style>/g, '');
  html = html.replace(/<script data-omelette-injected>[\s\S]*?<\/script>/g, '');
  must(!/data-omelette-injected/.test(html), 'omelette leftovers');
  html = html.replace(/<script src="\.\/support\.js"><\/script>\s*/g, '');
  must(!/support\.js/.test(html), 'support.js reference left');
  return html;
}

function extractHelmet(html) {
  const m = html.match(/<helmet>([\s\S]*?)<\/helmet>/);
  must(m, '<helmet> block not found');
  return { html: html.replace(m[0], ''), helmet: m[1] };
}

/* Die Logik des Designs (class Component extends DCLogic). v2 hat kein
   data-props-Attribut mehr — der Zustand steht als Klassenfeld im Skript. */
function extractLogic(html) {
  const m = html.match(/<script type="text\/x-dc" data-dc-script>([\s\S]*?)<\/script>/);
  must(m, 'data-dc-script block not found');
  return { html: html.replace(m[0], ''), js: m[1] };
}

// "a:b;c:d" -> "a:b !important;c:d !important"  (Inline-Styles schlägt nur !important)
function important(decls) {
  return decls.split(';').map(s => s.trim()).filter(Boolean)
    .map(d => (/!important$/i.test(d) ? d : d + ' !important')).join(';');
}

/* style-hover="…" ist ein Design-Host-Feature; support.js kennt es nicht.
   → data-hh="N" + echte :hover-Regel, nur für Zeigegeräte.
   Dazu zwei Kennzeichen für die Füllung in site.css: data-grund (Grundfarbe des
   Knopfs) und data-fuell (Farbe, die beim Überfahren hineinfährt). Sie kommen aus
   dem Inline-Stil, damit ein Knopf auf jeder Seite richtig füllt, egal welche
   laufende Nummer er dort bekommt. Schwarz mit hellem Rand (Kopfleiste) steht auf
   dunklem Grund und füllt rot, Schwarz ohne Rand steht auf Rot und füllt hell. */
function extractHover(html, prefix, counter) {
  const rules = [];
  html = html.replace(/\s+style="([^"]*)"\s+style-hover="([^"]*)"/g, (_, st, decls) => {
    const id = prefix + (++counter.n);
    rules.push('[data-hh="' + id + '"]:hover{' + important(decls) + '}');
    const bg = (st.match(/(?:^|;)background:([^;]+)/) || [])[1];
    must(!bg || bg === '#E10600' || bg === '#050506', 'button with unexpected background: ' + bg);
    const grund = !bg ? 'ohne' : bg === '#E10600' ? 'rot' : 'schwarz';
    const fuell = grund === 'rot' || (grund === 'schwarz' && !/border:1px solid/.test(st)) ? 'hell' : 'rot';
    return ' style="' + st + '" data-hh="' + id + '" data-grund="' + grund + '" data-fuell="' + fuell + '"';
  });
  must(!/style-hover=/.test(html), 'style-hover leftovers');
  return { html, rules };
}

/* <sc-if value="{{ x }}" hint-placeholder-val="{{ true|false }}"> → <div data-if="x">
   Der Startzustand kommt aus dem Platzhalter-Hinweis, damit die Seite ohne
   Skript genau so aussieht wie der erste Render des Designs. */
function convertScIf(html) {
  let n = 0;
  html = html.replace(/<sc-if\s+value="\{\{\s*([A-Za-z0-9_$]+)\s*\}\}"\s+hint-placeholder-val="\{\{\s*(true|false)\s*\}\}"\s*>/g, (_, name, init) => {
    n++;
    return '<div data-if="' + name + '" style="display:' + (init === 'true' ? 'contents' : 'none') + '">';
  });
  html = html.replace(/<\/sc-if>/g, '</div>');
  must(!/<sc-if|<\/sc-if>|hint-placeholder-val/.test(html), 'sc-if leftovers');
  return { html, count: n };
}

/* onClick="{{ fn }}" / onPointerEnter="{{ fn }}" → data-on-click="fn" …
   Der Shim in site.js hängt dafür echte Listener an. */
function convertHandlers(html) {
  let n = 0;
  html = html.replace(/\son([A-Z][A-Za-z]+)="\{\{\s*([A-Za-z0-9_$]+)\s*\}\}"/g, (_, ev, fn) => {
    n++;
    return ' data-on-' + ev.toLowerCase() + '="' + fn + '"';
  });
  return { html, count: n };
}

/* {{ statusText }} als Textknoten → <span data-text="statusText"></span> */
function convertText(html) {
  let n = 0;
  html = html.replace(/\{\{\s*([A-Za-z0-9_$]+)\s*\}\}/g, (_, name) => { n++; return '<span data-text="' + name + '"></span>'; });
  must(!/\{\{/.test(html), 'mustache leftovers in markup');
  return { html, count: n };
}

/* Das Design verlinkt Unterseiten als .dc.html — hier bekommen sie ihre
   echten Dateinamen. Unbekannte .dc.html-Ziele lassen den Build scheitern. */
const PAGE_MAP = {
  'HSK Performance Center.dc.html': './',   // die Startseite heißt kanonisch „/", nicht index.html
  'Coaching.dc.html': 'coaching.html',
  'Galerie.dc.html': 'galerie.html',
  'Termine.dc.html': 'termine.html',
  'Mitglied werden.dc.html': 'mitglied-werden.html',
  'Preise.dc.html': 'preise.html',
  'Training.dc.html': 'training.html',     // Bereiche + Geräte, seit Runde 14 nicht mehr auf der Startseite
  'Neu hier.dc.html': 'neu-hier.html',     // Einstieg, Für Frauen, alle Fragen
  'Impressum.dc.html': 'impressum.html',
  'Datenschutz.dc.html': 'datenschutz.html'
};
function rewritePageLinks(html) {
  html = html.replace(/href="([^"]*\.dc\.html)([#?][^"]*)?"/g, (_, file, tail) => {
    must(PAGE_MAP[file], 'unknown design page link: ' + file);
    return 'href="' + PAGE_MAP[file] + (tail || '') + '"';
  });
  must(!/\.dc\.html/.test(html), 'dc.html link left');
  return html;
}

/* Die Clips zeigten per absoluter URL auf die Live-Seite (das Design lief im
   Host ohne die Videos). Hier liegen sie im Repo — also relativ. */
const LIVE_ASSETS = 'https://chaos20140.github.io/hsk-performance-center/assets/';
function localizeMedia(s) {
  const before = count(/https:\/\/chaos20140\.github\.io\/hsk-performance-center\/assets\//g, s);
  s = s.split(LIVE_ASSETS).join('assets/');
  must(!/chaos20140\.github\.io/.test(s), 'live-site URL left');
  return { s, count: before };
}

/* Bilder unterhalb des Hero laden faul; das Logo und alles im Hero nicht. */
function lazyImages(html) {
  return html.replace(/<img (?![^>]*loading=)([^>]*src="assets\/(?!hsk-logo)[^"]*"[^>]*)>/g, '<img loading="lazy" decoding="async" $1>');
}

/* Wo eine 720-px-Fassung im Repo liegt, bekommt das Bild ein srcset. Die
   Originale sind 1100–1920 px breit — auf einer 354-px-Spalte lädt das Telefon
   sonst das Dreifache dessen, was es zeigen kann. Die Bühne der Trainings-
   bereiche stand deshalb auf langsamem Netz sekundenlang schwarz. */
function srcsetImages(html) {
  return html.replace(/<img ([^>]*?)src="assets\/([a-z0-9-]+)\.jpg"([^>]*)>/g, (m, vor, name, nach) => {
    if (/srcset=/.test(m)) return m;
    const klein = path.join(OUT, 'assets', name + '-720.jpg');
    if (!fs.existsSync(klein)) return m;
    const orig = path.join(OUT, 'assets', name + '.jpg');
    const breite = jpegBreite(orig);
    if (!breite || breite <= 800) return m;
    return '<img ' + vor + 'src="assets/' + name + '.jpg" srcset="assets/' + name + '-720.jpg 720w, assets/' + name + '.jpg ' + breite + 'w"' +
      ' sizes="(max-width: 900px) 100vw, 50vw"' + nach + '>';
  });
}

/* Breite aus dem JPEG-Kopf lesen (SOF0/SOF2-Segment) — kein Fremdcode nötig. */
function jpegBreite(datei) {
  const b = fs.readFileSync(datei);
  let i = 2;
  while (i < b.length - 9) {
    if (b[i] !== 0xFF) { i++; continue; }
    const marker = b[i + 1];
    if (marker >= 0xC0 && marker <= 0xCF && marker !== 0xC4 && marker !== 0xC8 && marker !== 0xCC) {
      return b.readUInt16BE(i + 7);
    }
    i += 2 + b.readUInt16BE(i + 2);
  }
  return 0;
}

/* Auf Unterseiten zeigen die Anker der Leiste/des Menüs/des Footers zurück
   auf die Startseite. */
function anchorsToIndex(html) {
  return html.replace(/href="#top"/g, 'href="./"').replace(/href="#([A-Za-z0-9_-]+)"/g, 'href="./#$1"');
}

/* Ein Block von einem Start-String bis zum passenden schließenden Tag. Zählt
   verschachtelte gleichnamige Tags mit, damit z. B. ein <div> mit inneren <div>s
   vollständig erwischt wird. */
function cutBlock(html, startMarker, tag, label) {
  const start = html.indexOf(startMarker);
  must(start > -1, 'block not found: ' + label);
  const open = new RegExp('<' + tag + '(\\s|>)', 'g');
  const close = '</' + tag + '>';
  let depth = 0, i = start;
  for (;;) {
    open.lastIndex = i;
    const o = open.exec(html);
    const c = html.indexOf(close, i);
    must(c > -1, 'block end not found: ' + label);
    if (o && o.index < c) { depth++; i = o.index + 1; continue; }
    depth--;
    i = c + close.length;
    if (depth === 0) break;
  }
  return { block: html.slice(start, i), rest: html.slice(0, start) + html.slice(i), start, end: i };
}

/* Alle Umformungen, die jeder Seitenteil durchläuft. */
function processFragment(html, hoverPrefix, counter) {
  html = convertScIf(html).html;
  html = convertHandlers(html).html;
  html = convertText(html).html;
  const hv = extractHover(html, hoverPrefix, counter);
  html = rewritePageLinks(hv.html);
  html = localizeMedia(html).s;
  html = lazyImages(html);
  html = srcsetImages(html);
  // Alle Videos sind stumme Atmosphäre; das Bild daneben trägt den Alt-Text.
  html = html.replace(/<video( [^>]*)>/g, '<video$1 aria-hidden="true">');
  // <wbr> ist eine Umbruchgelegenheit OHNE Trennzeichen (richtig für URLs, falsch
  // für Wörter): „Kein Massenbetrieb." bräche zu „KEIN MASSEN / BETRIEB." ohne
  // Bindestrich. &shy; bricht an derselben Stelle und setzt einen.
  html = html.replace(/<wbr>/g, '&shy;');
  must(!/<wbr>/.test(html), 'wbr leftovers');
  // Wo eine Telefon-Fassung des Clips im Repo liegt (assets/NAME-m.mp4, 960 px),
  // wird sie als data-src-mobile hinterlegt; site.js wählt sie auf dem Telefon.
  // Die Querformat-Fassungen sind bis zu 3,7 MB schwer — für eine 354-px-Karte.
  html = html.replace(/data-src="assets\/([a-z0-9-]+)\.mp4"/g, (m, name) =>
    fs.existsSync(path.join(OUT, 'assets', name + '-m.mp4'))
      ? m + ' data-src-mobile="assets/' + name + '-m.mp4"'
      : m);
  return { html: luft(html), rules: hv.rules };
}

/* Die Plakatschrift steht enger als 1,0. Ä, Ö, Ü ragen 0,95 em hoch (ein H nur 0,81), Komma und
   Semikolon 0,14 em tief: Beides stößt dann in die Nachbarzeile. Solche Überschriften bekommen
   data-luft und damit in site.css genug Abstand, auch künftige. "2" heißt: beides im selben Text.
   Kartentitel (h3, h4, div, span) mit gleichem style bekommen denselben Wert, sonst stünde einer
   in der Reihe tiefer als seine Nachbarn. */
function luft(html) {
  const re = /<(h[1-4]|div|span)( [^>]*Big Shoulders Display[^>]*)>([\s\S]*?)<\/\1>/g;
  const reihe = {};
  const stil = (tag, attr) => /^h[12]$/.test(tag) ? '' : (/ style="([^"]*)"/.exec(attr) || [])[1];
  const bedarf = (attr, inhalt) => {
    const text = inhalt.replace(/<[^>]*>/g, '').replace(/&[a-z]+;/g, '');
    if (!(parseFloat((/line-height:([\d.]+)/.exec(attr) || [])[1]) <= 1.1) || !/[a-zäöü]{2}/i.test(text)) return 0;
    return /[äöüÄÖÜ]/.test(text) ? (/[,;]/.test(text) ? 2 : 1) : /[,;]/.test(text) ? 1 : 0;
  };
  html.replace(re, (m, tag, attr, inhalt) => {
    const s = stil(tag, attr);
    if (s) reihe[s] = Math.max(reihe[s] || 0, bedarf(attr, inhalt));
    return m;
  });
  return html.replace(re, (m, tag, attr, inhalt) => {
    const n = Math.max(bedarf(attr, inhalt), reihe[stil(tag, attr)] || 0);
    return n && !/ data-luft/.test(attr) ? m.replace('<' + tag, '<' + tag + (n > 1 ? ' data-luft="2"' : ' data-luft')) : m;
  });
}

/* Dunkler Film hinter dem Kopf einer Unterseite: <!--FILM:name--> in build/pages/*.html.
   Dateien: assets/bg-name.mp4 (1280 px), bg-name-m.mp4 (854 px), bg-name.jpg (erstes Bild).
   Geladen und gestartet wird er erst von kopfFilm() im Skript, ohne Skript steht das Bild.
   Das Bild liegt als Hintergrund dahinter, nicht als poster: WebKit nimmt das poster schon beim
   Laden weg und zeigt bis zum ersten Filmbild Schwarz. */
function filmEinsetzen(src) {
  return src.replace(/<!--FILM:([a-z-]+)-->/g, (m, n) => {
    for (const e of ['.mp4', '-m.mp4', '.jpg']) must(fs.existsSync(path.join(OUT, 'assets', 'bg-' + n + e)), 'head film missing: bg-' + n + e);
    return '<div data-kopf-film style="background-image:url(assets/bg-' + n + '.jpg)"><video muted loop playsinline preload="none" data-src="assets/bg-' + n + '.mp4"></video></div>' +
      '<button data-kopf-pause type="button" aria-label="Hintergrundfilm anhalten" hidden></button>';
  });
}

/* ------------------------------------------------------------- head bits */

/* GitHub Pages setzt keine Antwort-Header; die Policy lebt deshalb im <meta>.
   default-src 'none' + Allowlist: die Seite lädt nichts außer sich selbst,
   die einzige Fremd-Einbettung ist die (per Klick freigegebene) Karte. */
const CSP = [
  "default-src 'none'",
  "base-uri 'none'",
  "form-action 'self' mailto:",       // ohne Skript geht das Formular als mailto: raus
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",   // das Design besteht aus Inline-Styles
  "img-src 'self'",
  "media-src 'self'",
  "font-src 'self'",
  "manifest-src 'self'",
  "connect-src 'none'",
  "object-src 'none'",
  "frame-src https://www.google.com"
].join('; ');

const FONT_FILES = [
  'big-shoulders-display-normal-100_900.woff2',
  'ibm-plex-mono-normal-400.woff2',
  'ibm-plex-mono-normal-500.woff2',
  'schibsted-grotesk-normal-400_900.woff2'
];

function head(meta) {
  const url = CANONICAL + (meta.file === 'index.html' ? '' : meta.file);
  const og = CANONICAL + 'assets/cine-rise-poster.jpg';
  return [
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
    '<meta http-equiv="Content-Security-Policy" content="' + CSP + '">',
    '<meta name="referrer" content="strict-origin-when-cross-origin">',
    '<title>' + esc(meta.title) + '</title>',
    '<meta name="description" content="' + esc(meta.desc) + '">',
    meta.noindex ? '<meta name="robots" content="noindex,follow">' : '',
    '<link rel="canonical" href="' + url + '">',
    '<meta property="og:type" content="website">',
    '<meta property="og:locale" content="de_DE">',
    '<meta property="og:site_name" content="HSK Performance Center">',
    '<meta property="og:title" content="' + esc(meta.title) + '">',
    '<meta property="og:description" content="' + esc(meta.desc) + '">',
    '<meta property="og:url" content="' + url + '">',
    '<meta property="og:image" content="' + og + '">',
    '<meta property="og:image:width" content="1600">',
    '<meta property="og:image:height" content="900">',
    '<meta property="og:image:alt" content="Die Halle des HSK Performance Center in Brilon">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="theme-color" content="#050506">',
    '<meta name="color-scheme" content="dark">',
    '<meta name="format-detection" content="telephone=no">',
    '<link rel="icon" type="image/svg+xml" href="assets/favicon.svg">',
    '<link rel="apple-touch-icon" href="assets/apple-touch-icon.png">',
    '<link rel="manifest" href="site.webmanifest">',
    FONT_FILES.map(f => '<link rel="preload" as="font" type="font/woff2" href="assets/fonts/' + f + '" crossorigin>').join('\n'),
    meta.file === 'index.html' ? jsonLd() : ''
  ].filter(Boolean).join('\n');
}

/* Strukturierte Daten für die Startseite — nur verbürgte Angaben. JSON-LD wird
   nicht ausgeführt, die CSP (script-src) greift dafür nicht. */
function jsonLd() {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'ExerciseGym',
    name: 'HSK Performance Center',
    url: CANONICAL,
    image: CANONICAL + 'assets/cine-rise-poster.jpg',
    telephone: '+49 160 90285812',
    email: 'sb@hsk.fitness',
    address: { '@type': 'PostalAddress', streetAddress: 'Strackestraße 22', postalCode: '59929', addressLocality: 'Brilon', addressCountry: 'DE' },
    geo: { '@type': 'GeoCoordinates', latitude: GEO.lat, longitude: GEO.lng },
    // hsk.fitness nennt „Montag – Sonntag 06.00 – 00.00 Uhr". Als Schluss steht
    // hier 23:59 statt 24:00: beides ist nach ISO 8601 zulässig, Suchmaschinen
    // lesen 24:00 aber uneinheitlich (mancherorts als „schließt um Mitternacht
    // des Vortags"). 23:59 ist eindeutig und meint dieselbe Öffnungszeit.
    openingHoursSpecification: [{ '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], opens: '06:00', closes: '23:59' }],
    founder: { '@type': 'Person', name: 'Steve Brenke' },
    sameAs: ['https://www.facebook.com/HSKPerformancecenter/']
  };
  return '<script type="application/ld+json">' + JSON.stringify(data).replace(/</g, '\\u003c') + '</script>';
}

/* ================================================================= main === */

function build() {
  let html = read(path.join(SRC, 'HSK Performance Center.dc.html'));
  html = stripOmelette(html);

  const logic = extractLogic(html);
  html = logic.html;

  const hel = extractHelmet(html);
  html = hel.html;
  let helmet = hel.helmet;

  // DSGVO: keine Schriften von Google. Dieselben Familien liegen im Repo.
  must(/fonts\.googleapis\.com/.test(helmet), 'expected Google Fonts link in helmet');
  helmet = helmet
    .replace(/^[ \t]*<link rel="preconnect" href="https:\/\/fonts\.(googleapis|gstatic)\.com"[^>]*>\r?\n?/gm, '')
    .replace(/^[ \t]*<link href="https:\/\/fonts\.googleapis\.com[^"]*" rel="stylesheet">\r?\n?/gm, '')
    .replace(/^[ \t]*<meta name="viewport"[^>]*>\r?\n?/m, '');
  must(!/fonts\.(googleapis|gstatic)\.com|<link|<meta/.test(helmet), 'helmet still carries links/metas');
  const sysStyle = helmet.match(/<style>([\s\S]*?)<\/style>/);
  must(sysStyle, 'helmet style block not found');
  const designCss = sysStyle[1].trim();

  html = html.replace(/<x-dc>\s*/, '').replace(/\s*<\/x-dc>/, '');
  must(!/<x-dc|<\/x-dc>/.test(html), 'x-dc wrapper left');
  const bodyStart = html.indexOf('<body>');
  must(bodyStart > -1, 'no <body>');
  let body = html.slice(bodyStart + 6, html.lastIndexOf('</body>')).trim();

  // ---- Texte für Einsteigerinnen und Einsteiger (build/texte.js) -------------
  // Zuerst, damit alle folgenden Anker schon den neuen Stand sehen.
  /* Drei getrennte Navigationen (Kopfleiste, Telefon-Menü, Fuß). Die Startseite
     zeigt nur noch Ausschnitte, deshalb führen die Punkte direkt auf die Seiten.
     Die Zeilen des Designs sind die Vorlage, der Inhalt kommt aus texte.js. */
  {
    const leiste = cutBlock(body, '<nav data-navlinks', 'nav', 'header nav');
    const punkte = leiste.block.match(/<a [^>]*>[^<]+<\/a>/g) || [];
    must(punkte.length === 5, 'Kopfleiste: expected 5 items, got ' + punkte.length);
    const kopf = leiste.block.slice(0, leiste.block.indexOf('>') + 1);
    body = body.replace(leiste.block, () => kopf + '\n    ' + TEXTE.NAV.leiste.map(([t, ziel]) =>
      '<a href="' + ziel + '" onPointerEnter="{{ navHover }}" onPointerLeave="{{ navOut }}">' + t + '</a>').join('') + '\n  </nav>');

    const zeilen = body.match(/^.*<a [^\n]*animation:hs-menu[^\n]*<\/a>.*$/gm) || [];
    must(zeilen.length === 7 && zeilen[0].indexOf('href="#training" onClick="{{ closeMenu }}"') > -1, 'Menü: expected 7 rows, got ' + zeilen.length);
    must(/>01<\/span>/.test(zeilen[0]) && />Training<\/span>/.test(zeilen[0]) && / \.05s both/.test(zeilen[0]), 'Menü: template row changed');
    const reihe = TEXTE.NAV.menue.map(([t, ziel], i) => zeilen[0]
      .replace('href="#training" onClick="{{ closeMenu }}"', 'href="' + ziel + '"' + (ziel[0] === '#' ? ' onClick="{{ closeMenu }}"' : ''))
      .replace('>01</span>', '>0' + (i + 1) + '</span>').replace('>Training</span>', '>' + t + '</span>')
      .replace(' .05s both', ' ' + (0.05 * (i + 1)).toFixed(2).replace(/^0/, '') + 's both')).join('\n');
    // erst die alten Zeilen weg, dann die neuen hinein: einzelne neue Zeilen sind
    // wortgleich mit alten und würden sonst selbst ersetzt
    zeilen.slice(1).forEach((z) => { body = einsetzen(body, z + '\n', ''); });
    body = einsetzen(body, zeilen[0], reihe);

    const spalte = />SEITE<\/span>((?:<a href="#[a-z]+">[^<]+<\/a>){6})<\/div>/;
    must(spalte.test(body), 'footer column SEITE not found');
    body = body.replace(spalte, () => '>SEITE</span>' + TEXTE.NAV.fuss.map(([t, ziel]) => '<a href="' + ziel + '">' + t + '</a>').join('') + '</div>');
  }
  for (const [alt, neu, n] of TEXTE.START) {
    const da = body.split(alt).length - 1;
    must(da === n, 'texte.js: "' + alt.slice(0, 60) + '" ' + da + 'x statt ' + n + 'x gefunden');
    body = body.split(alt).join(neu);
  }
  // FAQ: die erste Zeile des Designs ist die Vorlage, der Inhalt kommt aus texte.js
  {
    const zeile = /      <div style="border-bottom:1px solid rgba\(255,255,255,\.12\)"><div data-faq-head [^\n]*\n/g;
    const zeilen = body.match(zeile) || [];
    must(zeilen.length === 6, 'expected 6 FAQ rows in the design, got ' + zeilen.length);
    const teile = zeilen[0].match(/^([\s\S]*<h3 [^>]*>)[^<]+(<\/h3>[\s\S]*<p [^>]*>)[^<]+(<\/p>[\s\S]*)$/);
    must(teile, 'FAQ row template not readable');
    const neu = TEXTE.FAQ.map(([f, a]) => teile[1] + esc(f) + teile[2] + esc(a) + teile[3]).join('');
    let i = 0;
    body = body.replace(zeile, () => (i++ ? '' : neu));
  }
  // ---- Inhaltliche Anker, bevor irgendetwas umgeformt wird -------------------
  // Preis-Karten und Partner-Anfrage tragen ihr Anliegen in den Link — das
  // Formular auf „Mitglied werden" wählt den Eintrag dann vor.
  {
    const card = 'href="Mitglied werden.dc.html" style="margin-top:auto;';
    must(count(new RegExp(card.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), body) === 3, 'expected 3 price-card links');
    const ziel = ['zweijahre', 'einjahr', 'monat'];
    let k = 0;
    body = body.split(card).map((part, i, arr) => i < arr.length - 1 ? part + 'href="Mitglied werden.dc.html?ziel=' + ziel[k++] + '" style="margin-top:auto;' : part).join('');
    const partner = 'href="Mitglied werden.dc.html" style="display:inline-flex;align-items:center;gap:12px;background:#E10600;color:#fff;padding:15px 24px;';
    must(body.indexOf(partner) > -1, 'partner enquiry link not found');
    body = body.replace(partner, partner.replace('Mitglied werden.dc.html', 'Mitglied werden.dc.html?ziel=partner'));
  }

  // Der Karten-<iframe> im Design trägt src — in einem display:none-Block lädt
  // ein iframe trotzdem. Also data-src; site.js setzt src erst nach dem Klick.
  {
    // Mit `q=Adresse` setzt Google eine eigene Stecknadel. Sie steht unter dem
    // Filter (grayscale) grau im Bild — die Adresse ist damit auf einer grauen
    // Karte grau markiert. Mit `ll=` zentriert Google denselben Punkt OHNE
    // Nadel; die Marke setzen wir selbst, im Rot des Hauses. Geprüft: die
    // Kartenmitte trifft die Nadel der Adress-Fassung exakt.
    const mapSrc = 'src="https://www.google.com/maps?q=Strackestra%C3%9Fe%2022%2C%2059929%20Brilon&amp;output=embed"';
    must(body.indexOf(mapSrc) > -1, 'map iframe src not found');
    body = body.replace(mapSrc, 'data-map-frame data-src="https://www.google.com/maps?ll=' + GEO.lat + ',' + GEO.lng + '&amp;z=16&amp;output=embed"');
    must(!/<iframe[^>]*\ssrc="https/.test(body), 'a third-party iframe still loads on view');
    // Die Marke des Designs (hs-ping/hs-pin) stand außerhalb der sc-if-Blöcke: sie
    // lag über dem Einwilligungsfeld und war da, bevor es eine Karte gab. Jetzt
    // trägt der Kartenrahmen einen Zustand (data-karte: aus → laedt → da), den
    // armMap() im Shim schaltet; die Marke erscheint erst bei „da". Aussehen und
    // Bewegung stehen in site.css, ohne filter:drop-shadow auf bewegten Teilen.
    const rahmen = '<div style="position:relative;aspect-ratio:4/3;background:#0E0E11;border:1px solid rgba(255,255,255,.12);overflow:hidden">';
    must(count(new RegExp(rahmen.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&'), 'g'), body) === 1, 'map frame not found exactly once');
    body = body.replace(rahmen, rahmen.replace('<div style', '<div data-map-box data-karte="aus" style'));
    const marke = /        <div style="position:absolute;left:50%;top:50%;width:64px;height:64px;margin:-32px 0 0 -32px;[^\n]*\n(?:          <(?:span|svg)[^\n]*\n){3}        <\/div>\n/;
    must(marke.test(body) && count(/animation:hs-ping/g, body) === 2, 'design map marker not found');
    body = body.replace(marke, () =>
      '        <div data-map-laden aria-hidden="true"><span>Karte lädt</span><i></i></div>\n' +
      '        <div data-map-marke aria-hidden="true"><i data-map-puls></i><i data-map-puls></i>' +
      '<svg width="30" height="42" viewBox="0 0 30 42"><path d="M15 0C6.7 0 0 6.7 0 15c0 10.4 12.4 24.6 14 26.4.5.6 1.5.6 2 0C17.6 39.600 30 25.400 30 15 30 6.700 23.300 0 15 0z" fill="#E10600"/><circle cx="15" cy="15" r="5.500" fill="#F2EFEA"/></svg>' +
      '<span data-map-schild>HSK Performance Center</span></div>\n');
    must(!/hs-ping/.test(body), 'old map marker left');
    // Koordinaten-Chip: Wert aus GEO, Haken für site.css (deckt Googles Knopf ab)
    const chip = /<div style="(position:absolute;left:14px;top:14px;[^"]*)">(<span [^>]*><\/span>)51\.3956° N — 8\.5681° E<\/div>/;
    must(chip.test(body), 'coordinate chip not found');
    body = body.replace(chip, (_, st, punkt) => '<div data-map-ort style="' + st + '">' + punkt + GEO.lat.toFixed(4) + '° N — ' + GEO.lng.toFixed(4) + '° E</div>');
    // Das Element-Attribut würde die Seiten-Policy aufweichen (volle URL an Google)
    const rp = 'referrerpolicy="no-referrer-when-downgrade"';
    must(body.indexOf(rp) > -1, 'map referrerpolicy not found');
    body = body.replace(rp, 'referrerpolicy="strict-origin-when-cross-origin"');
    // Der Hinweis nennt nur die IP; Google setzt im Kartenfenster auch Cookies
    const gate = 'Die Karte wird von Google Maps geladen. Dabei wird deine IP-Adresse an Google übertragen.';
    must(body.indexOf(gate) > -1, 'map gate copy not found');
    body = body.replace(gate, 'Die Karte wird von Google Maps geladen. Dabei wird deine IP-Adresse an Google übertragen und Google kann Cookies setzen.');
    // Wer die Karte nicht laden will, soll denselben Weg bekommen wie alle
    // anderen: die Route, nicht nur die Suche nach der Adresse.
    const suche = 'href="https://www.google.com/maps/search/?api=1&amp;query=Strackestra%C3%9Fe+22+59929+Brilon"';
    must(body.indexOf(suche) > -1, 'map consent link not found');
    body = body.replace(suche, 'href="https://www.google.com/maps/dir/?api=1&amp;destination=' + encodeURIComponent(GEO.adresse) + '"');
    must(body.indexOf('In Google Maps öffnen ↗') > -1, 'map consent link label not found');
    body = body.replace('In Google Maps öffnen ↗', 'Route in Google Maps ↗');
  }

  // FAQ-Einleitung: die Nummer ist auf dem Telefon nur als Link wählbar
  // (format-detection=telephone=no schaltet die Auto-Erkennung ab)
  {
    const tel = '<span style="white-space:nowrap">0160 90285812, täglich 06–24 Uhr.</span>';
    must(body.indexOf(tel) > -1, 'FAQ intro not found');
    body = body.replace(tel, '<span style="white-space:nowrap"><a href="tel:+4916090285812" style="color:#F2EFEA;border-bottom:1px solid rgba(225,6,0,.6)">0160 90285812</a></span>'); // ohne Uhrzeit: die Halle ist bis 0 Uhr offen, das Telefon nicht besetzt
  }

  // Überschriften-Hierarchie: der Preise-Titel ist im Design der Wipe (ein <div>);
  // Screenreader bekommen eine unsichtbare h2.
  {
    const pre = '<section id="preise" data-screen-label="05 Preise" style="position:relative;background:#E10600;color:#050506;padding:clamp(20px,4vw,60px) clamp(18px,4vw,64px) clamp(90px,11vw,170px)">';
    must(body.indexOf(pre) > -1, 'preise section not found');
    body = body.replace(pre, pre + '\n  <h2 data-sr>Preise — Eine Leistung. Drei Laufzeiten.</h2>');
  }

  // Landmarken benennen, dekorative Nummern verbergen
  {
    const ovNav = '<nav style="display:flex;flex-direction:column">';
    must(body.indexOf(ovNav) > -1, 'overlay nav not found');
    body = body.replace(ovNav, '<nav aria-label="Hauptmenü" style="display:flex;flex-direction:column">');
    const hdNav = '<nav data-navlinks style=';
    must(body.indexOf(hdNav) > -1, 'header nav not found');
    body = body.replace(hdNav, '<nav data-navlinks aria-label="Seitennavigation" style=');
    const numRe = /<span style="font-family:'IBM Plex Mono',monospace;font-size:11px;letter-spacing:\.22em;color:#E10600;width:3ch">(\d\d)<\/span>/g;
    must(count(numRe, body) === TEXTE.NAV.menue.length, 'overlay numbers do not match texte.js');
    body = body.replace(numRe, '<span aria-hidden="true" style="font-family:\'IBM Plex Mono\',monospace;font-size:11px;letter-spacing:.22em;color:#E10600;width:3ch">$1</span>');
  }

  // Hero-HUD: „REC" wird zum Knopf, der Film und Laufschriften anhält (WCAG 2.2.2 —
  // bewegter Inhalt länger als 5 s braucht eine Pause). Optik bleibt.
  {
    const rec = '<span style="display:inline-flex;align-items:center;gap:8px"><span style="display:block;width:7px;height:7px;background:#E10600;animation:hs-blink 1.4s steps(1) infinite"></span>REC</span>\n        <span data-reel-label';
    must(body.indexOf(rec) > -1, 'hero REC label not found');
    body = body.replace(rec, '<button type="button" data-reel-toggle aria-pressed="false" aria-label="Film anhalten"><span style="display:block;width:7px;height:7px;background:#E10600;animation:hs-blink 1.4s steps(1) infinite"></span><span data-reel-toggle-text>REC</span></button>\n        <span data-reel-label');
  }

  // Hero-Film: die Quelle wählt site.js (Querformat-Clips am Rechner, die vier
  // Hochkant-Clips auf dem Telefon). Ohne src im Markup lädt das Telefon nicht
  // erst 1,3 MB Querformat, um sie dann zu verwerfen.
  // Auch das poster-Attribut fällt weg: der Vorab-Scanner des Browsers holt es,
  // bevor site.js überhaupt läuft — das Telefon lüde erst das 165-KB-Querformat
  // und danach das Hochkant-Poster. Das Standbild kommt jetzt aus site.css und
  // ist dort an die Bildschirmbreite gebunden.
  {
    const v0 = 'poster="assets/cine-rise-poster.jpg" src="https://chaos20140.github.io/hsk-performance-center/assets/cine-rise.mp4"';
    must(body.indexOf(v0) > -1, 'hero video layer 0 not found');
    body = body.replace(v0, 'data-src="assets/cine-rise.mp4" data-src-mobile="assets/m-racks.mp4"');
    must(fs.existsSync(path.join(OUT, 'assets', 'm-racks-poster.jpg')), 'mobile poster missing');
    must(!/poster="assets\/cine-rise-poster\.jpg"/.test(body), 'hero poster attribute left');
  }

  // Das erste Bühnenbild der Trainingsbereiche trägt die ganze Sektion — es darf
  // nicht faul laden, sonst steht dort beim schnellen Wischen eine schwarze Fläche.
  {
    const b1 = '<img src="assets/p-kraft.jpg" alt="Kraftbereich"';
    must(body.indexOf(b1) > -1, 'stage image 1 not found');
    body = body.replace(b1, '<img loading="eager" fetchpriority="high" src="assets/p-kraft.jpg" alt="Kraftbereich"');
  }

  // (Die Laufschrift trägt seit der Design-Überarbeitung selbst `data-marquee`
  //  und wird dort auf dem Telefon randlos gestellt — mein Patch dafür ist weg.)

  // Tastatur: FAQ-Zeilen und Bereichs-Zeilen sind klickbare <div>s. Sie bekommen
  // Rolle und Fokus; Enter/Leertaste löst in site.js den Klick aus.
  {
    // FAQ: <h3><button aria-expanded aria-controls> — echte Semantik, Tastatur nativ;
    // der Klick blubbert zum Design-Handler auf dem Kopf-<div>.
    const headRe = /<div data-faq-head onClick="\{\{ toggleFaq \}\}" (style="[^"]*")><h3 (style="[^"]*")>([^<]+)<\/h3><span data-faq-icon /g;
    must(count(headRe, body) === TEXTE.FAQ.length, 'FAQ heads do not match texte.js');
    let n = 0;
    body = body.replace(headRe, (_, s1, s2, q) => '<div data-faq-head onClick="{{ toggleFaq }}" ' + s1 + '><h3 ' + s2 + '><button type="button" data-faq-btn aria-expanded="false" aria-controls="faq-' + (++n) + '">' + q + '</button></h3><span data-faq-icon aria-hidden="true" ');
    let m = 0;
    must(count(/<div data-faq-body style=/g, body) === TEXTE.FAQ.length, 'FAQ bodies do not match texte.js');
    body = body.replace(/<div data-faq-body style=/g, () => '<div data-faq-body id="faq-' + (++m) + '" aria-hidden="true" style=');
    // Bereichs-Zeilen: klickbare <div>s bekommen Rolle, Fokus und einen kurzen Namen
    const names = ['Kraft', 'Athletik', 'Ausdauer'];
    const rowRe = /<div data-area-row="(\d)" onClick/g;
    must(count(rowRe, body) === 3, 'expected 3 area rows');
    body = body.replace(rowRe, (_, i) => '<div data-area-row="' + i + '" role="button" tabindex="0" aria-label="Bereich ' + names[+i] + ' anzeigen" onClick');
  }

  // Burger: Zustand für Screenreader (site.js schreibt aria-expanded nach)
  {
    const burger = '<button data-burger aria-label="Menü"';
    must(body.indexOf(burger) > -1, 'burger not found');
    body = body.replace(burger, '<button data-burger type="button" aria-label="Menü" aria-expanded="false" aria-controls="hsk-menu"');
    const overlay = '<div data-overlay style=';
    must(body.indexOf(overlay) > -1, 'overlay not found');
    body = body.replace(overlay, '<div data-overlay id="hsk-menu" style=');
  }

  // ---- Seitenteile herausschneiden (Chrome wird auf allen Seiten wiederverwendet)
  const boot = cutBlock(body, '<sc-if value="{{ booting }}"', 'sc-if', 'boot'); body = boot.rest;
  const progress = cutBlock(body, '<div data-progress', 'div', 'progress'); body = progress.rest;
  const overlay = cutBlock(body, '<sc-if value="{{ menu }}"', 'sc-if', 'overlay'); body = overlay.rest;
  const header = cutBlock(body, '<header data-nav', 'header', 'header'); body = header.rest;
  const footer = cutBlock(body, '<footer data-screen-label="Footer"', 'footer', 'footer'); body = footer.rest;
  const mbar = cutBlock(body, '<div data-mbar', 'div', 'mbar'); body = mbar.rest;
  const grain = cutBlock(body, '<svg aria-hidden="true" style="position:fixed', 'svg', 'grain'); body = grain.rest;
  // Die Filmkorn-Ebene liegt fix über dem ganzen Bild und mischt sich mit
  // `mix-blend-mode:overlay` ein. Das zwingt den Browser, bei JEDEM Bild den
  // kompletten Sichtbereich neu zu mischen — auf dem Telefon bremst das nicht
  // eine Animation, sondern das ganze Scrollen. Sie bekommt ein Kennzeichen,
  // damit site.css sie dort abschalten kann (siehe dort).
  must(grain.block.indexOf('mix-blend-mode:overlay') > -1, 'grain overlay not found');
  grain.block = grain.block.replace('<svg aria-hidden="true"', '<svg data-grain aria-hidden="true"');
  const loslegen = cutBlock(body, '<section id="loslegen"', 'section', 'loslegen');
  // (loslegen bleibt in der Startseite und wird zusätzlich als Schlussband der Unterseiten benutzt)

  // „voll" ist das ganze Design; die Startseite nimmt daraus nur Ausschnitte
  // (startseite()), die Details stehen auf den Unterseiten.
  const voll = body.trim();
  must(/^<section id="top"/.test(voll) && /<\/section>$/.test(voll), 'landing body is not a clean run of sections');
  const namen = (s) => (s.match(/data-screen-label="([^"]+)"/g) || []).map(x => x.slice(19, -1)).join('|');
  must(namen(voll) === '01 Hero|02 Haltung|03 Trainingsbereiche|04 Ausstattung|05 Preise|06 Partner|07 FAQ|08 Standort|09 Loslegen', 'unexpected design order: ' + namen(voll));
  const sections = startseite(voll);
  must(namen(sections) === '01 Hero|02 Haltung|Einstieg|03 Trainingsbereiche|04 Ausstattung|05 Preise|07 FAQ|08 Standort|09 Loslegen', 'unexpected section order: ' + namen(sections));

  // Produktions-CSS (Schriften, Fokus, Unterseiten, Rechtsseiten, Druck)
  const siteCss = read(path.join(__dirname, 'site.css')).replace(/\/\*[\s\S]*?\*\/\n?/g, ''); // Kommentare bleiben in der Quelle: rund 7 KB je Seite

  const hoverAll = [];
  const counter = { n: 0 };
  const chrome = {};
  for (const [k, v] of Object.entries({ boot, progress, overlay, header, footer, mbar, grain })) {
    const f = processFragment(v.block, 'c', counter);
    chrome[k] = f.html;
    hoverAll.push(...f.rules);
  }
  const main = processFragment(sections, 'h', counter);
  hoverAll.push(...main.rules);
  const band = processFragment(loslegen.block, 'b', counter);
  hoverAll.push(...band.rules);
  const chromeHover = hoverAll.slice();

  // Gegenprüfung der Design-Mechanik — Zahlen aus dem Original, nicht geraten
  must(count(/data-if="/g, chrome.boot + chrome.overlay + main.html) === 4, 'expected 4 sc-if blocks (booting, menu, mapOn, mapOff)');
  must(count(/data-text="statusText"/g, chrome.overlay + main.html) === 2, 'expected statusText twice');
  must(count(/data-on-/g, chrome.header + chrome.overlay + main.html) === 2 * TEXTE.NAV.leiste.length + 1 + 1 + 3 + 1 + 3,
    'event bindings: 2 je Punkt der Kopfleiste, Burger, Menü (Kontakt), 3 Bereiche, Karte, 3 Fragen; got ' + count(/data-on-/g, chrome.header + chrome.overlay + main.html));
  must(counter.n === 5, 'expected 5 style-hover rules (Kopfleiste, Hero, Preise, Loslegen, Kopie des Bands), got ' + counter.n);
  must(count(/<video data-reel-layer/g, main.html) === 2, 'expected 2 reel layers');
  must(/data-src="assets\/cine-rise\.mp4" data-src-mobile="assets\/m-racks\.mp4"/.test(main.html), 'hero clip sources not set');

  // ---------------------------------------------------------------- pages
  // Hover nur bei echter Maus — nicht per @media (hover:hover): Windows-Geräte mit
  // Touchscreen melden dort hover:none, auch mit Maus (§6 Nr. 36). Der Shim setzt
  // <html data-maus>. :where() hebt die Spezifität nicht; site.css baut darauf.
  const hoverCss = (rules) => {
    // genau ein Selektor und genau ein Block — sonst bekäme ein Teil keinen Vorsatz
    must(rules.every((r) => /^\[data-hh="[^",]+"\]:hover\{[^{}]*\}$/.test(r)), 'hover rule with unexpected selector or block');
    return rules.length ? rules.map((r) => ':where(html[data-maus]) ' + r).join('\n') : '';
  };

  // „Nach oben" meint die aktuelle Seite — auf Unterseiten also nicht die Startseite
  must(chrome.footer.indexOf('href="#top">NACH OBEN') > -1, 'footer "Nach oben" link not found');
  // Letzte Zeile der Fußzeile: wer die Seite gebaut hat (seit 14.09.2026).
  // Farbe der Zeile wie die Leiste darüber; der Link bekommt Knochenweiß und das
  // Rot beim Überfahren aus der globalen a-Regel des Designs — wie Impressum daneben.
  // Die Leiste muss das letzte Element sein: die Telefon-Regeln in site.css greifen
  // sie als footer>div:last-of-type. Die Unterstreichung ist nötig, weil der Link
  // mitten im Satz steht — Knochenweiß gegen Grau allein sind nur 2,44:1.
  // &nbsp; statt Leerzeichen: auf dem Telefon ist der Link inline-flex, dort fiele
  // ein normales Leerzeichen vor dem Pfeil weg.
  const creditRow = /(<a href="#top">NACH OBEN ↑<\/a>\s*<\/div>)/;
  must(count(new RegExp(creditRow.source, 'g'), chrome.footer) === 1, 'footer bottom row not found exactly once');
  must(new RegExp(creditRow.source + '\\s*</footer>\\s*$').test(chrome.footer), 'footer bottom row is no longer the last element of <footer>');
  chrome.footer = chrome.footer.replace(creditRow, `$1
  <p data-credit style="max-width:1500px;margin:18px auto 0;font-family:'IBM Plex Mono',monospace;font-size:10.5px;letter-spacing:.2em;line-height:1.8;color:#9A9AA2">ERSTELLT, DESIGNED &amp; GEHOSTET VON <a href="https://axion-studio.de/" target="_blank" rel="noopener" aria-label="Axion Studio (öffnet in neuem Tab)" style="text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px;text-decoration-color:rgba(242,239,234,.4)">AXION STUDIO&nbsp;<span aria-hidden="true">↗</span></a></p>`);
  const footerFor = (sub) => sub
    ? anchorsToIndex(chrome.footer).replace('href="./">NACH OBEN', 'href="#inhalt">NACH OBEN')
    : chrome.footer;

  function page(meta, opts) {
    const sub = meta.file !== 'index.html';
    const fix = (s) => sub ? anchorsToIndex(s).split('href="' + meta.file + '"').join('href="' + meta.file + '" aria-current="page"') : s;
    const rules = chromeHover.concat(opts.rules || []);
    return '<!DOCTYPE html>\n<html lang="de">\n<head>\n' + head(meta) + '\n<style>\n' +
      '/* --- Design-System (aus dem Claude-Design-Original) --- */\n' + designCss + '\n' +
      '/* --- style-hover → :hover (' + rules.length + ') --- */\n' + hoverCss(rules) + '\n' +
      '/* --- Produktionsschicht --- */\n' + siteCss + (opts.css ? '\n' + opts.css : '') + '\n</style>\n' +
      '<noscript><style>\n' +
      'body:not([data-sub]) #preise{margin-top:0!important}\n' +
      '/* Ohne Skript: kein Vorhang, kein Menü-Overlay, keine Fortschrittsleiste, kein Reel */\n' +
      '[data-if="booting"],[data-progress],[data-mbar],[data-reel-toggle]{display:none!important}\n' +
      '[data-nav]{animation:none!important;background:rgba(5,5,6,.72)!important}\n' +
      '@media (max-width:900px){body:has([data-kopf-film]) [data-nav]{background:#050506!important}}\n' +
      '[style*="animation"]{animation-delay:0s!important}\n' +
      '/* Der Öffnungsstatus kommt aus Skript — ohne Skript steht die feste Zeit */\n' +
      '[data-text="statusText"]::after{content:"TÄGLICH 06:00–00:00 UHR"}\n' +
      '/* Der rote Vorhang trägt die Preise — ohne Skript steht er offen */\n' +
      '[data-wipe]{clip-path:none!important;position:relative!important}\n' +
      '@media (max-width:900px){body:not([data-sub]) [data-areas]{height:auto!important}body:not([data-sub]) #ausstattung{height:auto!important;margin-top:0!important}}\n' +
      '/* Aufklappbares steht ohne Skript offen */\n' +
      '[data-faq-body]{max-height:none!important}[data-faq-icon]{display:none!important}\n' +
      '[data-area-copy]{max-height:none!important;opacity:1!important;margin-top:14px!important}\n' +
      '</style></noscript>\n' +
      '</head>\n<body' + (sub ? ' data-sub' : '') + '>\n' +
      '<a data-skip href="#' + (sub ? 'inhalt' : 'haltung') + '">Zum Inhalt springen</a>\n' +
      (opts.boot ? chrome.boot + '\n' : '') +
      chrome.progress + '\n' +
      fix(chrome.overlay) + '\n' +
      fix(chrome.header) + '\n' +
      '<main id="inhalt">\n' + opts.main + '\n</main>\n' +
      footerFor(sub) + '\n' +
      (opts.mbar === false ? '' : fix(chrome.mbar) + '\n') +
      chrome.grain + '\n' +
      '<script src="assets/js/site.js"></script>\n' +
      '<script src="assets/js/marquee.js"></script>\n' +
      (opts.skript ? '<script src="assets/js/' + opts.skript + '"></script>\n' : '') +
      '</body>\n</html>\n';
  }

  const pages = [];
  const emit = (meta, opts) => {
    fs.writeFileSync(path.join(OUT, meta.file), page(meta, opts), 'utf8');
    pages.push(meta);
  };

  emit({
    file: 'index.html',
    title: 'HSK Performance Center — Fitnessstudio in Brilon',
    desc: 'Fitnessstudio in Brilon für den Einstieg und für Erfahrene: persönliche Einweisung, Personal Training, Probetraining ohne Verpflichtung. Täglich 06:00–00:00 Uhr.'
  }, {
    boot: true,
    // „Derselbe Dienstag": eigener Abschnitt mit eigenem CSS und Skript, nur auf der Startseite
    main: einsetzen(main.html, '<section id="einstieg"', read(path.join(__dirname, 'start', 'dienstag.html')).trim() + '\n\n<section id="einstieg"'),
    css: read(path.join(__dirname, 'dienstag.css')).trim(),
    skript: 'dienstag.js'
  });

  // Unterseiten: eigener Inhalt aus build/pages/, Schlussband aus der Startseite
  const subPage = (file, title, desc, extra) => {
    let src = read(path.join(__dirname, 'pages', file));
    if (extra && extra.pre) src = extra.pre(src);
    src = filmEinsetzen(src);
    const c = { n: 0 };
    const f = processFragment(src, file.replace(/\.html$/, '').replace(/[^a-z]/g, '') + '-', c);
    const mainHtml = f.html + (extra && extra.noBand ? '' : '\n' + band.html);
    emit({ file, title, desc }, { main: mainHtml, rules: f.rules, mbar: extra && extra.mbar });
  };

  subPage('coaching.html', 'Coaching & Personal Training — HSK Performance Center',
    'Personal Training in Brilon, auch für den Einstieg: Trainingsplanung, Rückenfitness, Ernährungsberatung. Steve Brenke, Trainer seit 2001.',
    { pre: renderBiografie });
  subPage('galerie.html', 'Galerie — HSK Performance Center',
    'Die Halle in Brilon: Sprintbahn, Racks, Lifting-Plattformen, Spiegelwand, Umkleiden. Fotos und Clips aus dem Studio.');
  subPage('termine.html', 'Termine — HSK Performance Center',
    'Probetraining, Beratung vor Ort und aktuelle Termine im HSK Performance Center Brilon.',
    { pre: renderTermine });
  subPage('preise.html', 'Preise — HSK Performance Center',
    'Mitgliedschaft ab 49,90 € im Monat: 24 Monate, 12 Monate oder monatlich kündbar — immer derselbe Umfang. Alle Details, einmalige Gebühr, Tageskarte, Wellhub.',
    { pre: (s) => einsetzen(einsetzen(s, '<!--PREISE-->', preiseBlock(voll)), '<!--PARTNER-->', ohneNummer(abschnitt(voll, 'partner'), '06 — PARTNER')) });
  subPage('training.html', 'Training & Geräte — HSK Performance Center',
    'Kraft, Athletik und Ausdauer unter einem Dach: geführte Geräte, Racks, Plattformen, eigene Sprintbahn und Laufbänder im Studio in Brilon.',
    { pre: (s) => trainingSeite(s, voll) });
  subPage('neu-hier.html', 'Neu hier? Dein Einstieg — HSK Performance Center',
    'Noch nie trainiert oder lange Pause? So läuft dein Einstieg in Brilon: vorbeikommen, zur Probe trainieren, persönliche Einweisung. Mit Antworten auf die häufigsten Fragen.',
    { pre: (s) => {
      const felder = (s.match(/type="checkbox" value="(\w+)"/g) || []).map(x => x.match(/value="(\w+)"/)[1]);
      must(felder.join() === Object.keys(WOMIT).join(), 'choices on neu-hier.html differ from WOMIT: ' + felder);
      return einsetzen(stiftEinsetzen(s), '<!--FAQ-->', ohneNummer(abschnitt(voll, 'faq'), '07 — FAQ', 'HÄUFIGE FRAGEN'));
    } });
  subPage('mitglied-werden.html', 'Mitglied werden — HSK Performance Center',
    'Probetraining oder Mitgliedschaft anfragen. Wir melden uns persönlich. Strackestraße 22, Brilon, täglich 06:00–00:00 Uhr geöffnet.',
    { noBand: true, mbar: false });

  // Rechtsseiten aus den v1-Quellen (Text unverändert), Gestaltung im neuen System
  const legal = (srcName, h1, intro, otherHref, otherLabel) => {
    const f = processFragment(legalPage(srcName, h1, intro, otherHref, otherLabel), 'l', { n: 0 });
    return { main: f.html, rules: f.rules, mbar: false };
  };
  emit({ file: 'impressum.html', title: 'Impressum — HSK Performance Center', noindex: true,
    desc: 'Impressum und Anbieterkennzeichnung des HSK Performance Center, Strackestraße 22, 59929 Brilon.' },
    legal('Impressum.dc.html', 'Impressum', 'Angaben gemäß § 5 DDG (Digitale-Dienste-Gesetz) und § 18 Abs. 2 MStV.', 'datenschutz.html', 'Datenschutz'));
  emit({ file: 'datenschutz.html', title: 'Datenschutzerklärung — HSK Performance Center', noindex: true,
    desc: 'Datenschutzerklärung des HSK Performance Center, Brilon: Umgang mit personenbezogenen Daten, Rechtsgrundlagen und Betroffenenrechte.' },
    legal('Datenschutz.dc.html', 'Datenschutz<wbr>erklärung', 'Informationen zur Verarbeitung personenbezogener Daten nach Art. 13 und 14 DSGVO.', 'impressum.html', 'Impressum'));

  // ---------------------------------------------------------------- site.js
  writeSiteJs(logic.js);
  for (const n of ['marquee.js', 'dienstag.js']) fs.copyFileSync(path.join(__dirname, n), path.join(OUT, 'assets', 'js', n));

  buildStatic(pages);

  // Schlussprüfungen über alle erzeugten Seiten
  for (const p of pages) {
    const out = read(path.join(OUT, p.file));
    // (canonical/og-URLs dürfen auf die Live-Adresse zeigen — Medien nicht)
    must(!/style-hover=|\.dc\.html|\{\{|<sc-if|src="https?:\/\/[^"]*\.(mp4|jpg|svg|woff2)"|fonts\.googleapis/.test(out), p.file + ': leftovers');
    // JSON-LD wird nicht ausgeführt; jedes andere Inline-Skript wäre ein CSP-Verstoß
    must(!/<script(?![^>]*\ssrc=)(?![^>]*application\/ld\+json)/.test(out), p.file + ': inline script (CSP)');
    const ext = out.match(/(?:src|href)="https?:\/\/[^"]+"/g) || [];
    for (const e of ext) must(/^(?:src|href)="https:\/\/(www\.google\.com\/maps|www\.facebook\.com\/HSKPerformancecenter\/)/.test(e) || e === 'href="https://axion-studio.de/"' || e.startsWith('href="' + CANONICAL), p.file + ': unexpected external reference ' + e);
    for (const m of out.matchAll(/(?:src|href|poster|data-src|data-src-mobile|data-poster-mobile)="(assets\/[^"#?]+)"/g)) must(fs.existsSync(path.join(OUT, m[1])), p.file + ': missing asset ' + m[1]);
    for (const m of out.matchAll(/href="([a-z0-9-]+\.html)/g)) must(fs.existsSync(path.join(OUT, m[1])), p.file + ': dead page link ' + m[1]);
    must(!/href="index\.html/.test(out), p.file + ': links to index.html instead of ./');
    must(out.indexOf('STIFT:') < 0, p.file + ': pen placeholder left over');
    for (const m of out.matchAll(/<use href="#([^"]+)"/g)) must(out.split('id="' + m[1] + '"').length === 2, p.file + ': pen shape missing or doubled: ' + m[1]);
  }
  for (const f of FONT_FILES) must(fs.existsSync(path.join(OUT, 'assets', 'fonts', f)), 'font missing: ' + f);
  // die Clip-Listen des Reels (Desktop + Hochkant) müssen im Repo liegen
  const siteJs = read(path.join(OUT, 'assets', 'js', 'site.js'));
  const clips = [...siteJs.matchAll(/\['([a-z-]+)', '\d\d \/ \d\d — /g)].map(m => m[1]);
  must(clips.length === 14, 'expected 14 reel clips in site.js, got ' + clips.length);
  for (const c of clips) must(fs.existsSync(path.join(OUT, 'assets', c + '.mp4')), 'reel clip missing: ' + c);

  console.log('canonical : ' + CANONICAL);
  console.log('form mode : ' + FORM_MODE);
  console.log('pages     : ' + pages.map(p => p.file).join(', '));
  console.log('hover     : ' + counter.n + ' (landing)   bindings: ' + count(/data-on-/g, chrome.header + chrome.overlay + main.html));
  console.log('OK');
}

/* Steves Porträt aus biografie.json. Ohne Foto steht dort das Monogramm — so
   sieht das Feld auch dann fertig aus, wenn das Bild noch fehlt. */
function portraet() {
  if (!BIO.portrait) return '<div data-bio-mono role="img" aria-label="' + esc(BIO.portraitAlt) + '"><span aria-hidden="true">SB</span></div>';
  must(/^[a-z0-9-]+\.jpg$/.test(BIO.portrait), 'biografie.json: portrait must be a plain .jpg name');
  must(fs.existsSync(path.join(OUT, 'assets', BIO.portrait)), 'biografie.json: portrait not in assets/: ' + BIO.portrait);
  return '<img src="assets/' + BIO.portrait + '" alt="' + esc(BIO.portraitAlt) + '">';
}

/* ---- Bausteine der Startseite und der Unterseiten ----
   abschnitt(): eine ganze Sektion aus dem Design. einsetzen(): genau eine Marke
   ersetzen. ohneNummer(): „06 — PARTNER" trägt auf einer Unterseite keine Nummer. */
const abschnitt = (voll, id) => cutBlock(voll, '<section id="' + id + '"', 'section', id).block;
function einsetzen(s, marke, was) {
  must(s.split(marke).length === 2, 'marker not found exactly once: ' + marke.slice(0, 80));
  return s.replace(marke, () => was);
}
const ohneNummer = (s, alt, neu) => einsetzen(s, alt, neu || alt.replace(/^\d\d — /, ''));

/* ---- „Neu hier?": der rote Trainerstift ----
   Die Striche sind vorgerechnete Formen (build/stift.js schreibt stift.json).
   <!--STIFT:name--> in den Inhalten wird hier zum Inline-SVG. Alles Zierde, also
   aria-hidden; ohne Skript stehen die Striche fertig da. */
const STIFT = JSON.parse(read(path.join(__dirname, 'stift.json')));
const WOMIT = { ruecken: 'Rücken & Haltung', abnehmen: 'Abnehmen', kraft: 'Kraft aufbauen', wieder: 'Wieder einsteigen' };
function stiftEinsetzen(html) {
  const zu = ' aria-hidden="true" focusable="false">';
  const kasten = (k) => { const b = STIFT[k].box; return [b[0] - 6, b[1] - 6, b[2] - b[0] + 12, b[3] - b[1] + 12]; };
  const rund = (x) => +x.toFixed(3);
  // Striche am Wort: 492 Einheiten = 1em, y = 0 ist die Grundlinie
  const amWort = (k, innen) => { const v = kasten(k), em = (x) => rund(x / 492) + 'em';
    return '<svg data-zug="' + k + '" viewBox="' + v.join(' ') + '" style="left:' + em(v[0]) + ';top:calc(var(--grund) + ' + em(v[1]) + ');width:' + em(v[2]) + ';height:' + em(v[3]) + '"' + zu + (innen || '<path d="' + STIFT[k].d + '"/>') + '</svg>'; };
  // Hantel: Bild 1500 × 480 Einheiten, Mitte y = 0
  const amBild = (k, attr) => { const v = kasten(k), pz = (x, g) => rund(x / g * 100) + '%';
    return '<svg data-zug="' + attr + ' viewBox="' + v.join(' ') + '" preserveAspectRatio="none" style="left:' + pz(v[0], 1500) + ';top:' + pz(v[1] + 240, 480) + ';width:' + pz(v[2], 1500) + ';height:' + pz(v[3], 480) + '"' + zu + '<path d="' + STIFT[k].d + '"/></svg>'; };
  const haken = (n) => '<svg data-zug="haken" viewBox="3 -78 280 280"' + zu + '<use href="#stift-haken-' + n + '"/></svg>';
  const kv = kasten('kreis');
  const teile = {
    vorlage: '<svg data-stift-vorlage width="0" height="0"' + zu + '<defs>' + [1, 2, 3].map(n => '<path id="stift-haken-' + n + '" d="' + STIFT['h' + n].d + '"/>').join('') + '<path id="stift-link" d="' + STIFT.link.d + '"/></defs></svg>',
    strich: amWort('hin') + amWort('her'),
    kreis: amWort('kreis', '<mask id="stift-maske" maskUnits="userSpaceOnUse" x="' + kv[0] + '" y="' + kv[1] + '" width="' + kv[2] + '" height="' + kv[3] + '"><path d="' + STIFT.kreis.mitte + '" pathLength="1" fill="none" stroke="#fff" stroke-width="58"/></mask><path mask="url(#stift-maske)" d="' + STIFT.kreis.d + '"/>'),
    hantel: '<div data-hantel data-marke aria-hidden="true">' + amBild('stange', 'stange"') + amBild('ring', 'ring"') + [1, 2, 3].map(n => amBild('s' + n, 'scheibe" data-scheibe="' + n + '"')).join('') + '</div>',
    link: '<svg data-linkstrich viewBox="0 0 600 50" preserveAspectRatio="none"' + zu + '<use href="#stift-link"/></svg>'
  };
  [1, 2, 3].forEach(n => { teile['haken' + n] = '<i data-kasten data-marke aria-hidden="true">' + haken(n) + '</i>'; teile['feld' + n] = '<i data-kasten aria-hidden="true">' + haken(n) + '</i>'; });
  return html.replace(/<!--STIFT:(\w+)-->/g, (m, k) => { must(k in teile, 'unknown pen stroke: ' + k); return teile[k]; });
}

/* Die Startseite (Runde 14: kurz und knapp, nur Ausschnitte der
   Unterseiten). Hero, Trainingsbereiche und Schlussband kommen unverändert aus dem
   Design, der Rest aus build/start/*.html. Was hier fehlt, steht vollständig auf
   training.html, neu-hier.html, preise.html und coaching.html. */
/* Google-Bewertungen: Zahlen und Texte stehen in build/stimmen.js */
function stimmenHtml() {
  const S = require('./stimmen');
  const e = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  must(/^[1-5],\d$/.test(S.note) && Number.isInteger(S.anzahl) && S.stand, 'stimmen.js: note, anzahl, stand');
  must(/^https:\/\/www\.google\.com\/maps\?cid=\d+$/.test(S.link), 'stimmen.js: link');
  must(S.stimmen.length && S.stimmen.every((s) => s.text && s.name), 'stimmen.js: jede Stimme braucht text und name');
  const stern = [0, 1, 2, 3, 4].map((i) => '<path transform="translate(' + i * 22 + ')" d="M10 0l3 6.6 7 .8-5.2 4.9 1.4 7.1L10 15.9l-6.2 3.5 1.4-7.1L0 7.4l7-.8z"/>').join('');
  return '  <div data-stimmen>\n' +
    '    <div data-stimmen-kopf>\n' +
    '      <p><strong>' + e(S.note).replace(',', '<i>,</i>') + '</strong><svg viewBox="0 0 108 20" aria-hidden="true">' + stern + '</svg><span data-sr> von 5 Sternen</span></p>\n' +
    '      <a href="' + e(S.link) + '" target="_blank" rel="noopener noreferrer">' + S.anzahl + ' Bewertungen bei Google <span aria-hidden="true">↗</span></a>\n' +
    '    </div>\n' +
    '    <ul data-stimmen-liste>\n' + S.stimmen.map((s) =>
      '      <li><blockquote>„' + e(s.text) + '“</blockquote><cite>' + e(s.name) + '</cite></li>\n').join('') +
    '    </ul>\n' +
    '    <p data-stimmen-hinweis>Auswahl aus den Google-Rezensionen, Stand ' + e(S.stand) + '. Die Rezensionen werden nicht überprüft.</p>\n' +
    '  </div>';
}

function startseite(voll) {
  const teil = (n) => read(path.join(__dirname, 'start', n + '.html')).trim();
  const haltung = einsetzen(einsetzen(teil('haltung'), '<!--STIMMEN-->', stimmenHtml()), '<!--LAUFBAND-->', cutBlock(abschnitt(voll, 'haltung'), '<div data-marquee', 'div', 'marquee').block);

  // Roter Vorhang: trägt jetzt auch die drei Preise, damit dafür keine eigene
  // Sektion nötig ist. Die Beträge kommen aus den Preiskarten des Designs.
  const betraege = (abschnitt(voll, 'preise').match(/line-height:\.85">\d+,\d\d</g) || []).map(s => s.match(/\d+,\d\d/)[0]);
  must(betraege.length === 3, 'expected 3 prices, got ' + betraege.length);
  const modelle = [['24 Monate', 'Laufzeit', 'zweijahre'], ['12 Monate', 'Laufzeit', 'einjahr'], ['Monatlich', 'kündbar', 'monat']];
  let vorhang = cutBlock(abschnitt(voll, 'ausstattung'), '<div data-wipe ', 'div', 'wipe').block;
  vorhang = vorhang.replace(/<div data-wipe-sub [^\n]*<\/div>/, () => '<div data-wipe-sub data-wipe-preise>' + modelle.map(([n, z, k], i) =>
    '\n        <a href="Mitglied werden.dc.html?ziel=' + k + '"><span>' + n + '<small>' + z + '</small></span><strong>' + betraege[i] + '&nbsp;€<small>pro Monat</small></strong><i aria-hidden="true">→</i></a>').join('') + '\n        <p>zzgl. einmalig 129,00&nbsp;€ Gebühr</p>\n      </div>');
  must(abschnitt(voll, 'preise').indexOf('129,00') > -1, 'one-time fee not found in the design');
  must(count(/data-wipe-sub/g, vorhang) === 1 && count(/\?ziel=/g, vorhang) === 3, 'wipe prices not set');
  // clip-path nimmt dem verdeckten Teil ohnehin jeden Klick
  vorhang = einsetzen(vorhang, 'pointer-events:none;', '');
  vorhang = einsetzen(vorhang, '<div data-wipe-label style', '<h2 data-sr>Preise: Eine Leistung. Drei Laufzeiten.</h2>\n      <div data-wipe-label aria-hidden="true" style');
  vorhang = einsetzen(vorhang, '<div data-wipe-title style', '<div data-wipe-title aria-hidden="true" style');
  const ausstattung = einsetzen(teil('ausstattung'), '<!--VORHANG-->', '  ' + vorhang);

  // FAQ: nur die in texte.js markierten Fragen, dazu der Weg zu allen
  let i = 0;
  let faq = ohneNummer(abschnitt(voll, 'faq'), '07 — FAQ', '06 — FRAGEN')
    .replace(/^ *<div style="border-bottom:1px solid rgba\(255,255,255,\.12\)"><div data-faq-head [^\n]*\n/gm, (z) => TEXTE.FAQ[i++][2] ? z : '');
  must(i === TEXTE.FAQ.length && count(/data-faq-head/g, faq) === 3, 'FAQ rows for the landing: ' + count(/data-faq-head/g, faq));
  const nummer = /(>0160 90285812<\/a><\/span><\/p>)/;
  must(count(new RegExp(nummer.source, 'g'), faq) === 1, 'FAQ intro end not found');
  faq = faq.replace(nummer, '$1\n      <a data-mehr href="Neu hier.dc.html#faq">Alle Fragen <span aria-hidden="true">→</span></a>');

  // Standort: Parken als eine Zeile, der Rest steht in den Fragen
  let kontakt = ohneNummer(abschnitt(voll, 'kontakt'), '08 — STANDORT', '07 — STANDORT');
  const parken = /<span style="[^"]*">Kostenfreie Parkplätze auf dem Parkdeck[^<]*<\/span>/;
  must(parken.test(kontakt), 'parking row not found');
  kontakt = kontakt.replace(parken, '<span style="font-size:16px;line-height:1.55">Kostenfrei auf dem Parkdeck, Einfahrt Kirchenstraße</span>');
  // eigener Hook für die Telefon-Regel (Zeile darf neben der Beschriftung nicht umbrechen)
  kontakt = einsetzen(kontakt, 'font-size:34px;line-height:.9">Täglich', 'font-size:34px;line-height:.9" data-zeit>Täglich');
  const weg = /\n *<p style="[^"]*">Nur wenige Gehminuten[^<]*<\/p>/;
  must(weg.test(kontakt), 'closing line of kontakt not found');
  kontakt = kontakt.replace(weg, '');

  // Handy (Runde 14): zwei Wege wandern ans Ende ihres Abschnitts, der Ort steht unter der Straße.
  // [data-nur-m] gibt es nur bis 900 px, die Gegenstücke für den Computer tragen data-hide-m oder
  // werden in site.css („Handy schlank") ausgeblendet.
  const training = einsetzen(abschnitt(voll, 'training'), '<div data-areas-foot', '<a data-mehr data-nur-m href="Training.dc.html">Alle Bereiche und Geräte <span aria-hidden="true">→</span></a>\n      <div data-areas-foot');
  const faqEnde = /(\n  <\/div>\s*<\/section>\s*)$/;
  must(faqEnde.test(faq), 'FAQ end not found');
  faq = faq.replace(faqEnde, '\n    <a data-mehr data-nur-m href="Neu hier.dc.html#faq">Alle Fragen <span aria-hidden="true">→</span></a>$1');
  const strasse = /(22<span style="color:#E10600">\.<\/span><\/h2>)/;
  must(count(new RegExp(strasse.source, 'g'), kontakt) === 1, 'street headline not found');
  kontakt = kontakt.replace(strasse, '$1\n    <p data-nur-m data-ort>59929 Brilon</p>');

  return [abschnitt(voll, 'top'), haltung, stiftEinsetzen(teil('einstieg')), training, ausstattung, teil('preise'), faq, kontakt, abschnitt(voll, 'loslegen')].join('\n\n');
}

/* training.html: Texte der drei Bereiche und das Geräteraster aus dem Design */
function trainingSeite(src, voll) {
  const texte = (abschnitt(voll, 'training').match(/<p data-area-copy [^>]*>[^\n]+?<\/p>/g) || []).map(p => p.replace(/<[^>]+>/g, ''));
  must(texte.length === 3, 'expected 3 area texts');
  ['KRAFT', 'ATHLETIK', 'AUSDAUER'].forEach((k, i) => { src = einsetzen(src, '<!--' + k + '-->', texte[i]); });
  const eq = abschnitt(voll, 'ausstattung');
  const inhalt = cutBlock(eq, '<div style="padding:clamp(80px,11vw,170px)', 'div', 'equipment content').block;
  must(count(/data-eq-card/g, inhalt) === 6, 'expected 6 equipment cards');
  return einsetzen(src, '<!--AUSSTATTUNG-->', ohneNummer(inhalt, '04 — AUSSTATTUNG'));
}

/* Biografie auf coaching.html. Text, Stationen und Foto: build/biografie.json */
function renderBiografie(src) {
  must(src.indexOf('<!--BIOGRAFIE-->') > -1, 'biografie placeholder not found');
  must(BIO.absaetze.length && BIO.stationen.length, 'biografie.json is empty');
  return src.replace('<!--BIOGRAFIE-->', () => `<div data-bio-text>
        ${BIO.absaetze.map((a) => '<p>' + esc(a) + '</p>').join('\n        ')}
      </div>
      <ol data-bio-weg>
        ${BIO.stationen.map((s) => '<li><span>' + esc(s.wann) + '</span><div><strong>' + esc(s.titel) + '</strong><p>' + esc(s.text) + '</p></div></li>').join('\n        ')}
      </ol>`).replace('<!--PORTRAET-->', portraet).replace('<!--BIO-TITEL-->', () => esc(BIO.ueberschrift));
}

/* Preisblock der Startseite (Karten + Leistungen), 1:1 für die Preisseite.
   Der Link „Alle Details" zeigt dort auf sich selbst und wird durch die FAQ ersetzt. */
function preiseBlock(sections) {
  const sec = cutBlock(sections, '<section id="preise"', 'section', 'preise').block;
  const inner = cutBlock(sec, '<div style="max-width:1500px;margin:0 auto">', 'div', 'preise inner').block;
  const details = '<a href="Preise.dc.html" style="color:#050506;font-family:\'IBM Plex Mono\',monospace;font-size:11px;letter-spacing:.2em;text-transform:uppercase;border-bottom:1px solid #050506;align-self:flex-start;padding-bottom:3px">Alle Details zu den Preisen →</a>';
  must(inner.indexOf(details) > -1, 'price details link not found');
  return inner.replace(details, () => details.replace('href="Preise.dc.html"', 'href="Neu hier.dc.html#faq"').replace('Alle Details zu den Preisen →', 'Häufige Fragen →'));
}

/* Termine — aus build/events.json gerendert. Ein neuer Termin ist ein Eintrag
   in der JSON-Datei, kein Markup. */
function renderTermine(src) {
  const events = JSON.parse(read(path.join(__dirname, 'events.json')));
  must(Array.isArray(events) && events.length, 'events.json is empty');
  const rows = events.map((e) => {
    must(!e.ctaHref || /^(#[A-Za-z0-9_-]+|[A-Za-z ]+\.dc\.html(\?[a-z=]+)?|https:\/\/www\.facebook\.com\/)/.test(e.ctaHref), 'events.json: unexpected ctaHref ' + e.ctaHref);
    return `
      <article data-termin>
        <div>
          <div data-termin-wann>${esc(e.wann)}</div>
          <div data-termin-zusatz>${esc(e.zusatz || '')}</div>
        </div>
        <div>
          <h2>${esc(e.titel)}</h2>
          <p>${esc(e.text)}</p>
        </div>
        <div data-termin-tail>
          ${e.status ? '<span data-termin-status><span></span>' + esc(e.status) + '</span>' : ''}
          ${e.ctaHref ? '<a href="' + esc(e.ctaHref) + '">' + esc(e.ctaText || 'Mehr') + ' <span aria-hidden="true">→</span></a>' : ''}
        </div>
      </article>`;
  }).join('\n');
  must(src.indexOf('<!--TERMINE-->') > -1, 'termine placeholder not found');
  return src.replace('<!--TERMINE-->', () => rows);
}

/* ===================================================== Rechtsseiten === */

/* Der Text der v1-Rechtsseiten bleibt wörtlich; nur die Gestaltung wird auf das
   neue System umgestellt. Dafür werden alle Inline-Styles entfernt und die
   Elemente über site.css ([data-legal]) gesetzt. */
function legalPage(srcName, h1, intro, otherHref, otherLabel) {
  let html = read(path.join(SRC, srcName));
  html = stripOmelette(html);
  const m = html.match(/<main[^>]*>([\s\S]*?)<\/main>/);
  must(m, srcName + ': <main> not found');
  let inner = m[1];

  // Kopf (Eyebrow, H1, Intro) und Schlusszeile werden neu gesetzt
  const startMarker = srcName === 'Impressum.dc.html' ? '<section style=' : '<nav data-toc';
  const s = inner.indexOf(startMarker);
  must(s > -1, srcName + ': content start not found');
  const e = inner.indexOf('<div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:clamp(48px,6vw,80px)');
  must(e > s, srcName + ': content end not found');
  inner = inner.slice(s, e);

  if (srcName === 'Impressum.dc.html') {
    // Die EU-Plattform zur Online-Streitbeilegung gibt es nicht mehr.
    const odr = 'Die Europäische Kommission stellt eine Plattform zur Online-Streitbeilegung bereit. ';
    must(inner.indexOf(odr) > -1, 'ODR sentence not found');
    inner = inner.replace(odr, '');
    // Die neue Startseite trägt keine „Musterbild"-Kennzeichnungen mehr (die
    // KI-Musterbilder Coach/Empfang werden nicht mehr gezeigt).
    const bild = ' Entsprechende Abbildungen sind auf der Startseite als „Musterbild" gekennzeichnet.';
    must(inner.indexOf(bild) > -1, 'Bildnachweis sentence not found');
    inner = inner.replace(bild, ' Das mit „Symbolfoto“ gekennzeichnete Bild stammt von Pexels (Foto: Tnarg) und wurde nicht in unserem Studio aufgenommen. Weitere Fotos stammen vom Instagram-Kanal des HSK Performance Center.');
  } else {
    // Die Erklärung muss zur Site passen — diese Sätze stehen in der Quelle und werden hier festgenagelt
    const verweise = 'Facebook (Fußbereich, Termine) sowie auf Google Maps bzw. Apple Karten (Kartenbereich)';
    must(inner.indexOf(verweise) > -1, 'external links sentence missing');
    // Fußbereich verlinkt Axion Studio (14.09.2026), Startseite die Google-Bewertungen (27.12.2026)
    inner = inner.replace(verweise, 'Facebook (Fußbereich, Termine), auf Google Maps bzw. Apple Karten (Kartenbereich), auf unsere Google-Bewertungen (Startseite) sowie auf die Website von Axion Studio (Fußbereich)');
    must(inner.indexOf('Google kann im eingebetteten Kartenfenster eigene Cookies setzen') > -1, 'maps cookie sentence missing');
    must(inner.indexOf('Ihr Anliegen (z.&nbsp;B. Probetraining') > -1, 'form field sentence missing');
    const stand = 'Stand: 2. September 2026';
    must(inner.indexOf(stand) > -1, 'Stand not found');
    inner = inner.replace(stand, 'Stand: 27. Dezember 2026');
    must(!/Platzhalter|\[ … \]/.test(inner), 'placeholder note still present');
  }

  inner = inner.replace(/\s+style="[^"]*"/g, '').replace(/\s+style-hover="[^"]*"/g, '');
  must(!/style=/.test(inner), srcName + ': inline style left');
  inner = inner.replace(/href="HSK Performance Center\.dc\.html"/g, 'href="./"');
  must(!/\.dc\.html/.test(inner), srcName + ': dc link left');
  // Abschnittsnummern sind Dekoration; das Inhaltsverzeichnis ist eine benannte Landmarke
  inner = inner.replace(/<h2><span>(\d\d)<\/span>/g, '<h2><span aria-hidden="true">$1</span>');
  inner = inner.replace('<nav data-toc>', '<nav data-toc aria-label="Inhaltsverzeichnis">');

  return `<section data-legal style="position:relative;background:#050506;padding:clamp(130px,18vh,210px) clamp(18px,4vw,64px) clamp(90px,11vw,170px)">
  <div style="max-width:860px;margin:0 auto">
    <div style="display:flex;align-items:center;gap:14px;font-family:'IBM Plex Mono',monospace;font-size:11px;letter-spacing:.26em;color:#9A9AA2"><span style="display:block;width:28px;height:1px;background:#E10600"></span>RECHTLICHES</div>
    <h1 style="margin:clamp(22px,3vw,40px) 0 0;font-family:'Big Shoulders Display',Impact,sans-serif;font-weight:900;font-size:clamp(56px,10vw,150px);line-height:.86;text-transform:uppercase;color:#F2EFEA">${h1}<span style="color:#E10600">.</span></h1>
    <p style="margin:clamp(22px,3vw,40px) 0 clamp(44px,6vw,74px);max-width:60ch;font-size:clamp(15px,1.15vw,18px);line-height:1.7;color:#C4C4CA;text-wrap:pretty">${intro}</p>
    <div data-legal-body>
${inner.trim()}
    </div>
    <div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:clamp(48px,6vw,80px);padding-top:clamp(26px,3.4vw,40px);border-top:1px solid rgba(255,255,255,.12)">
      <a href="./" style="display:inline-flex;align-items:center;gap:12px;background:#E10600;color:#fff;padding:17px 28px;font-family:'IBM Plex Mono',monospace;font-size:11px;letter-spacing:.2em;text-transform:uppercase;font-weight:500;transition:background .3s,color .3s" style-hover="background:#F2EFEA;color:#050506">Zur Startseite</a>
      <a href="${otherHref}" style="display:inline-flex;align-items:center;gap:12px;color:#F2EFEA;padding:17px 28px;font-family:'IBM Plex Mono',monospace;font-size:11px;letter-spacing:.2em;text-transform:uppercase;border:1px solid rgba(255,255,255,.22);transition:border-color .3s,color .3s" style-hover="border-color:#E10600;color:#E10600">${otherLabel}</a>
    </div>
  </div>
</section>`;
}

/* ============================================================ site.js === */

/* Die Design-Logik wird wörtlich übernommen und an markierten Stellen
   (HSK-PATCH) angepasst; der Shim darunter ersetzt die Design-Runtime. */
function patchLogic(js) {
  const patch = (anchor, replacement, label) => {
    must(js.indexOf(anchor) > -1, 'patch anchor not found: ' + label);
    js = js.replace(anchor, replacement);
  };

  // 0) Statt Kreuzheben und Kreidehand: Geräte und Kettlebells (Runde 13)
  patch("['cine-lift', '03 / 10 — KREUZHEBEN']", "['v-mirror', '03 / 10 — GERÄTE']", 'reel lift');
  patch("['cine-grip', '10 / 10 — GRIFF']", "['v-kettle', '10 / 10 — KETTLEBELLS']", 'reel grip');
  patch("const labels = ['03 / 10 — KREUZHEBEN',", "const labels = ['03 / 10 — GERÄTE',", 'area labels');

  // 1) Clips liegen im Repo, nicht auf der Live-Seite
  patch("const base = 'https://chaos20140.github.io/hsk-performance-center/assets/';",
        "const base = 'assets/'; // HSK-PATCH 1: Clips aus dem Repo", 'base url');

  // 2) Vorhang nur dort, wo er existiert (Startseite) — und nie, wenn jemand
  //    per Anker kommt (index.html#preise): scrollTo(0,0) würde den Sprung fressen.
  patch("    window.scrollTo(0, 0);\n    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;\n    if (reduced) { this.setState({ booting: false }); }\n    else {",
        "    // HSK-PATCH 16: Telefon-Kennzeichen, bevor irgendetwas anderes läuft.\n" +
        "    // Die Design-Logik setzt `this._mobile` selbst in sync(); hier steht es\n" +
        "    // nur für das, was VOR dem ersten sync() gebraucht wird (Reel-Quellen).\n" +
        "    this._mobile = window.innerWidth <= 900;\n" +
        "    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;\n" +
        "    // HSK-PATCH 2: Vorhang nur mit Vorhang-Markup, nie bei Anker-Aufruf\n" +
        "    const skipBoot = reduced || !document.querySelector('[data-if=\"booting\"]') || !!location.hash;\n" +
        "    if (skipBoot) { this.setState({ booting: false }); this.skipIntroDelays(); }\n" +
        "    else {\n      window.scrollTo(0, 0);", 'boot');

  // 3) Sparsame Verbindung: Poster statt Film, kein Reel.
  // 8) Hochkant-Telefon: die vier Hochkant-Clips (derselbe Raum, fürs Telefon
  //    gerahmt, ein Viertel der Bytes) statt der 16:9-Kinoclips, von denen
  //    object-fit:cover auf 9:16 zwei Drittel wegschneidet. Die Quelle des
  //    ersten Layers wird hier gesetzt, nicht im Markup.
  patch("    this.reel = { base, clips, i: 0, layer: 0, hold: 4600, t0: performance.now(), timer: 0, fails: 0, paused: false, swapping: false };",
        "    // HSK-PATCH 8: Hochkant-Clips auf dem Telefon\n" +
        "    const portrait = !!(window.matchMedia && window.matchMedia('(max-width: 900px) and (orientation: portrait)').matches);\n" +
        "    const mobileClips = [['m-racks', '01 / 04 — RACKS'], ['m-platform', '02 / 04 — PLATTFORM'], ['m-cardio', '03 / 04 — AUSDAUER'], ['m-sprint', '04 / 04 — SPRINTBAHN']];\n" +
        "    const list = portrait ? mobileClips : clips;\n" +
        "    this.reel = { base, clips: list, i: 0, layer: 0, hold: 4600, t0: performance.now(), timer: 0, fails: 0, paused: false, swapping: false };\n" +
        "    this.reel.portrait = portrait;\n" +
        "    const v0 = document.querySelector('[data-reel-layer=\"0\"]');\n" +
        "    if (v0 && portrait && v0.dataset.posterMobile) v0.setAttribute('poster', v0.dataset.posterMobile);\n" +
        "    const lab0 = document.querySelector('[data-reel-label]'); if (lab0) lab0.textContent = list[0][1];\n" +
        "    // HSK-PATCH 3: Save-Data / 2G → das Posterbild bleibt, kein Videoabruf\n" +
        "    const conn = navigator.connection;\n" +
        "    if (conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ''))) {\n" +
        "      if (v0) { v0.removeAttribute('autoplay'); v0.preload = 'none'; }\n" +
        "      this.reel.paused = true; this.reel.saveData = true; return;\n    }\n" +
        "    // Quelle erst setzen, wenn der Hero im Bild ist (sonst lädt ein Anker-Aufruf ins Leere);\n" +
        "    // setReelPaused(false) holt sie nach, sobald jemand hochscrollt\n" +
        "    // (der Sprung zum Anker passiert in Chromium erst nach DOMContentLoaded — der Hash zählt deshalb mit)\n" +
        "    const offscreen = (window.scrollY || 0) >= (window.innerHeight || 1) || (!!location.hash && location.hash !== '#top');\n" +
        "    if (v0 && !v0.getAttribute('src') && !offscreen) {\n" +
        "      v0.src = (portrait && v0.dataset.srcMobile) || v0.dataset.src;\n" +
        "      v0.muted = true; v0.loop = true; const pr = v0.play(); if (pr && pr.catch) pr.catch(() => {});\n" +
        "    }", 'save-data + portrait reel');

  // 9) Layer 1 trägt preload="none": manche Engines schieben den Abruf dann auf, bis
  //    play() kommt — canplay käme nie, der Schnitt liefe in den 9-s-Timeout.
  patch("    nxt.muted = true; nxt.loop = true;\n    nxt.src = r.base + r.clips[next][0] + '.mp4';",
        "    nxt.muted = true; nxt.loop = true;\n    nxt.preload = 'auto'; // HSK-PATCH 9\n    nxt.src = r.base + r.clips[next][0] + '.mp4';", 'cut preload');

  // 10) playAll() hängt an jedem Wheel-/Pointer-/Tastenereignis (Autoplay-Freigabe).
  //     Ungebremst startet es die pausierte oder unsichtbare Reel-Ebene immer wieder.
  patch("  playAll() {\n    document.querySelectorAll('video[autoplay]').forEach((v) => { v.muted = true; v.loop = true; const p = v.play(); if (p && p.catch) p.catch(() => {}); });\n  }",
        "  playAll() {\n" +
        "    // HSK-PATCH 10: die Reel-Ebenen nur anstoßen, wenn das Reel läuft und es die aktive Ebene ist\n" +
        "    const r = this.reel;\n" +
        "    document.querySelectorAll('video[autoplay]').forEach((v) => {\n" +
        "      if (v.hasAttribute('data-reel-layer')) {\n" +
        "        if (!r || r.paused || r.userPaused || r.saveData || String(r.layer) !== v.getAttribute('data-reel-layer') || !v.getAttribute('src')) return;\n" +
        "      }\n" +
        "      v.muted = true; v.loop = true; const p = v.play(); if (p && p.catch) p.catch(() => {});\n" +
        "    });\n  }", 'playAll');

  // 11) Bereichs-Videos nur, wenn die Sektion im Bild ist (vorher startete der erste
  //     Clip schon beim Laden der Seite, der letzte lief nach dem Durchscrollen ewig)
  patch("    const r = sec.getBoundingClientRect();\n    const grid = document.querySelector('[data-areas-grid]');",
        "    const r = sec.getBoundingClientRect();\n" +
        "    // HSK-PATCH 11: außerhalb des Sichtfelds kein Bereichs-Video\n" +
        "    if (r.top > vh || r.bottom < 0) {\n" +
        "      if (this._activeArea !== -1) { this._activeArea = -1; document.querySelectorAll('[data-area-media] video').forEach((v) => { if (!v.paused) v.pause(); }); }\n" +
        "      return;\n    }\n" +
        "    const grid = document.querySelector('[data-areas-grid]');", 'areasFx guard');

  // 12) Reel-Start: keine Schnitte bei reduzierter Bewegung (der Film läuft, die
  //     Effekte nicht); pausiert starten, wenn der Hero nicht im Bild ist.
  patch("    this.reel.cutAt = performance.now();\n    this._reelRaf = requestAnimationFrame(this.reelTick);\n    this.scheduleCut();\n  }",
        "    this.reel.cutAt = performance.now();\n    this._reelRaf = requestAnimationFrame(this.reelTick);\n" +
        "    // HSK-PATCH 12\n" +
        "    this.reel.noCuts = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);\n" +
        "    if ((window.scrollY || 0) >= (window.innerHeight || 1) || (!!location.hash && location.hash !== '#top')) { this.setReelPaused(true); return; }\n" +
        "    if (!this.reel.noCuts) this.scheduleCut();\n  }", 'bootReel tail');
  patch("      else if (k === r.layer) { v.muted = true; v.loop = true; const pr = v.play(); if (pr && pr.catch) pr.catch(() => {}); }",
        "      else if (k === r.layer) {\n" +
        "        if (!v.getAttribute('src') && v.dataset.src) v.src = (r.portrait && v.dataset.srcMobile) || v.dataset.src; // HSK-PATCH 12b\n" +
        "        v.muted = true; v.loop = true; const pr = v.play(); if (pr && pr.catch) pr.catch(() => {});\n      }", 'setReelPaused src');
  patch("    if (paused) clearTimeout(r.timer); else { r.cutAt = performance.now(); this.scheduleCut(); }",
        "    if (paused) clearTimeout(r.timer); else if (!r.noCuts) { r.cutAt = performance.now(); this.scheduleCut(); }", 'setReelPaused cuts');

  // 20) Timecode und Segmentleiste stehen unter `data-hide-m`, sind auf dem Telefon
  //     also ausgeblendet — die Bild-für-Bild-Schleife schrieb dort trotzdem elf
  //     Werte pro Frame in unsichtbare Elemente und suchte sie jedes Mal neu.
  //     Am Rechner werden die Knoten jetzt einmal gemerkt.
  patch("        const tc = document.querySelector('[data-tc]');",
        "        const tc = this._tc || (this._tc = document.querySelector('[data-tc]')); // HSK-PATCH 20", 'reelTick tc');
  patch("        document.querySelectorAll('[data-seg]').forEach((seg, k) => {",
        "        (this._segs || (this._segs = document.querySelectorAll('[data-seg]'))).forEach((seg, k) => {", 'reelTick segs');
  patch("    this.reel.cutAt = performance.now();\n    this._reelRaf = requestAnimationFrame(this.reelTick);",
        "    this.reel.cutAt = performance.now();\n" +
        "    if (!this._mobile) this._reelRaf = requestAnimationFrame(this.reelTick); // HSK-PATCH 20b", 'reelTick start');

  // 22) Die Hover-Clips der Ausstattungs- und Galeriekarten sind Querformat-
  //     Fassungen bis 3,7 MB. Auf dem Telefon läuft die 960-px-Fassung (-m.mp4).
  patch("      eqEnter: (e) => {\n        const v = e.currentTarget.querySelector('video');\n        if (!v) return;\n        if (!v.getAttribute('src')) v.src = v.dataset.src;",
        "      eqEnter: (e) => {\n        const v = e.currentTarget.querySelector('video');\n        if (!v) return;\n" +
        "        if (!v.getAttribute('src')) v.src = (this._mobile && v.dataset.srcMobile) || v.dataset.src; // HSK-PATCH 22", 'eqEnter mobile');

  // 34) Dasselbe für die Clips der drei Trainingsbereiche
  patch("if (on) { if (!v.getAttribute('src')) v.src = v.dataset.src; v.muted = true; v.loop = true;",
        "if (on) { if (!v.getAttribute('src')) v.src = (this._mobile && v.dataset.srcMobile) || v.dataset.src; /* HSK-PATCH 34 */ v.muted = true; v.loop = true;", 'areasFx mobile');

  // 35) Sanftes Rollen nur, wenn keine reduzierte Bewegung gewünscht ist
  patch("        window.scrollTo({ top: top + span * (i / 3 + 0.08), behavior: 'smooth' });",
        "        window.scrollTo({ top: top + span * (i / 3 + 0.08), behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); // HSK-PATCH 35", 'goArea motion');

  // 36) Die Preise auf dem Vorhang erst antippbar, wenn man sie sieht
  patch("      if (sub) sub.style.opacity = String(Math.min(1, Math.max(0, (p - 0.78) / 0.2)));\n",
        "      if (sub) { sub.style.opacity = String(Math.min(1, Math.max(0, (p - 0.78) / 0.2))); sub.style.pointerEvents = p > 0.88 ? '' : 'none'; } // HSK-PATCH 36\n", 'wipe prices tap');
  patch("      words.forEach((el) => { el.style.transform = 'none'; });\n",
        "      words.forEach((el) => { el.style.transform = 'none'; });\n      if (sub) sub.style.pointerEvents = ''; // HSK-PATCH 36b\n", 'wipe prices mouse');

  // 13) Pause-Knopf im HUD (WCAG 2.2.2) — ein Nutzerstopp überdauert das Scrollen
  patch("    this.setReelPaused(p >= 1);",
        "    this.setReelPaused(p >= 1 || !!(this.reel && this.reel.userPaused)); // HSK-PATCH 13", 'heroFx pause');
  patch("  setReelPaused(paused) {",
        "  toggleReel() {\n" +
        "    const r = this.reel; if (!r || r.saveData) return;\n" +
        "    r.userPaused = !r.userPaused;\n" +
        "    this.setReelPaused(r.userPaused || (window.scrollY || 0) >= (window.innerHeight || 1));\n" +
        "    document.documentElement.dataset.reel = r.userPaused ? 'paused' : 'playing';\n" +
        "    const b = document.querySelector('[data-reel-toggle]');\n" +
        "    if (b) {\n" +
        "      b.setAttribute('aria-pressed', r.userPaused ? 'true' : 'false');\n" +
        "      b.setAttribute('aria-label', r.userPaused ? 'Film abspielen' : 'Film anhalten');\n" +
        "      const t = b.querySelector('[data-reel-toggle-text]'); if (t) t.textContent = r.userPaused ? 'PAUSE' : 'REC';\n" +
        "    }\n  }\n  setReelPaused(paused) {", 'toggleReel');

  // 14) Öffnungsstatus nach Brilon-Zeit, nicht nach der Uhr des Besuchers
  patch("    const h = new Date().getHours();",
        "    // HSK-PATCH 14\n" +
        "    let h = new Date().getHours();\n" +
        "    try {\n" +
        "      // de-DE formatiert „12 Uhr\" — deshalb formatToParts statt Number(format())\n" +
        "      const part = new Intl.DateTimeFormat('de-DE', { hour: 'numeric', hour12: false, timeZone: 'Europe/Berlin' }).formatToParts(new Date()).find((p) => p.type === 'hour');\n" +
        "      const bh = part ? parseInt(part.value, 10) : NaN;\n" +
        "      if (!isNaN(bh)) h = bh % 24;\n" +
        "    } catch (e) {}", 'berlin time');
  patch("  bootReel() {\n    const base",
        "  bootReel() {\n    if (!document.querySelector('[data-reel-layer]')) return; // HSK-PATCH 3b: Unterseiten haben kein Reel\n    const base", 'reel guard');
  patch("    const r = this.reel; if (!r || r.paused === paused) return;",
        "    const r = this.reel; if (!r || r.saveData || r.paused === paused) return; // HSK-PATCH 3c", 'setReelPaused guard');

  // 4) Karte: Einwilligung merken, wie auf der alten Seite (Schlüssel bleibt,
  //    die Datenschutzerklärung nennt ihn)
  patch("      loadMap: () => this.setState({ mapOn: true }),",
        "      loadMap: () => { try { localStorage.setItem('hsk.map.consent', '1'); } catch (e) {} this.setState({ mapOn: true }); const l = document.querySelector('[data-map-open]'); if (l) l.focus(); }, // HSK-PATCH 4", 'loadMap');
  patch("    this._clock = setInterval(() => { if (this._alive) this.forceUpdate(); }, 60000);",
        "    this._clock = setInterval(() => { if (this._alive) this.forceUpdate(); }, 60000);\n" +
        "    // HSK-PATCH 4b: gemerkte Karten-Einwilligung anwenden\n" +
        "    let mapOk = false; try { mapOk = localStorage.getItem('hsk.map.consent') === '1'; } catch (e) {}\n" +
        "    if (mapOk && document.querySelector('[data-if=\"mapOn\"]')) this.setState({ mapOn: true });\n" +
        "    // HSK-PATCH 7: Tab im Hintergrund → Reel anhalten, kein Nachladen ins Leere\n" +
        "    this._onVis = () => { if (!this.reel) return; if (document.hidden) this.setReelPaused(true); else if ((this._heroP === undefined ? (window.scrollY || 0) < window.innerHeight : parseFloat(this._heroP) < 1) && !this.reel.userPaused) this.setReelPaused(false); };\n" +
        "    document.addEventListener('visibilitychange', this._onVis);", 'mount tail');

  // 5) Drei Dinge an der Kopfleiste auf einmal (ein Patch, weil sie dieselbe
  //    Zeile betreffen — getrennte Patches würden einander die Anker wegziehen):
  //    WebKit vor Safari 18 kennt backdrop-filter nur mit Präfix; auf Unterseiten
  //    ist die Leiste ab dem ersten Pixel gefüllt (kein Film darunter); und
  //    geschrieben wird nur beim Zustandswechsel — backdrop-filter in jedem
  //    Scroll-Frame neu zu setzen ist auf iOS teuer.
  patch("    if (nav) { const on = p > 0.85; nav.style.background = on ? 'rgba(5,5,6,.72)' : 'transparent'; nav.style.backdropFilter = on ? 'blur(14px)' : 'none'; nav.style.borderBottom = on ? '1px solid rgba(255,255,255,.08)' : '1px solid transparent'; }",
        "    if (nav) { // HSK-PATCH 5\n" +
        "      const on = document.querySelector('[data-hero-video]') ? p > 0.85 : y > 24;\n" +
        "      if (this._navOn !== on) {\n" +
        "        this._navOn = on;\n" +
        "        nav.style.background = on ? 'rgba(5,5,6,.72)' : 'transparent';\n" +
        "        nav.style.backdropFilter = on ? 'blur(14px)' : 'none';\n" +
        "        nav.style.webkitBackdropFilter = on ? 'blur(14px)' : 'none';\n" +
        "        nav.style.borderBottom = on ? '1px solid rgba(255,255,255,.08)' : '1px solid transparent';\n" +
        "      }\n    }", 'nav scrim');

  // 6) Menüzustand für Screenreader und CSS
  patch("    this.setState({ menu: open });\n    document.documentElement.style.overflow = open ? 'hidden' : '';",
        "    // HSK-PATCH 6: Fokus wandert ins Menü und zurück, der Rest der Seite ist derweil inert\n" +
        "    const ae = document.activeElement;\n" +
        "    const wasInOverlay = !!(ae && ae.closest && ae.closest('[data-overlay]'));\n" +
        "    this.setState({ menu: open });\n    document.documentElement.style.overflow = open ? 'hidden' : '';\n" +
        "    document.documentElement.dataset.menu = open ? 'open' : 'closed';\n" +
        "    const btn = document.querySelector('[data-burger]');\n" +
        "    if (btn) { btn.setAttribute('aria-expanded', open ? 'true' : 'false'); btn.setAttribute('aria-label', open ? 'Menü schließen' : 'Menü'); }\n" +
        "    document.querySelectorAll('main, footer, [data-mbar], [data-navlinks]').forEach((el) => { try { el.inert = open; } catch (e) {} });\n" +
        "    if (open) { const first = document.querySelector('[data-overlay] a'); if (first) first.focus(); }\n" +
        "    else if (wasInOverlay && btn) btn.focus();", 'setMenu');

  // Hilfsmethode für Patch 2: die Eintrittsanimationen sind auf den Vorhang
  // getaktet (2,3–3,05 s). Ohne Vorhang wartet niemand darauf.
  patch("  bootReel() {",
        "  skipIntroDelays() {\n" +
        "    document.querySelectorAll('[style*=\"animation\"]').forEach((el) => {\n" +
        "      const d = parseFloat(el.style.animationDelay || '0');\n" +
        "      if (d >= 2) el.style.animationDelay = Math.max(0, d - 2.3).toFixed(2) + 's';\n" +
        "    });\n  }\n  bootReel() {", 'skipIntroDelays');

  // 15) Flüssiges Scrollen — drei Eingriffe, alle ohne jede Wirkung aufs Bild.
  //
  //     a) Der Scroll-Pfad (sync + heroFx/pinFx/areasFx/wipeFx) suchte seine
  //        Elemente in JEDEM Bild neu: 35 querySelector-Aufrufe pro Frame. Sie
  //        werden jetzt einmal gemerkt. Nur dieser Abschnitt wird umgestellt —
  //        die Handler in renderVals() greifen auf Knoten zu, die erst später
  //        entstehen (der Kartenlink), die dürfen nicht gemerkt werden.
  //     b) Zwischen Stil-Schreibvorgängen wurden Höhen gelesen
  //        (`hpin.offsetHeight`, `grid.offsetHeight`). Jede solche Messung nach
  //        einem Schreibvorgang zwingt den Browser zu einem neuen Layout —
  //        Bild für Bild. Beide Höhen hängen nur an der Bildschirmhöhe und
  //        werden jetzt nur bei deren Änderung gemessen.
  //     c) Der Parallax las und schrieb im Wechsel, Element für Element: bei
  //        fünf Bildern fünf erzwungene Layouts je Frame. Jetzt erst alle
  //        Messungen, dann alle Schreibvorgänge.
  {
    const von = js.indexOf('  sync() {');
    const bis = js.indexOf('  renderVals() {');
    must(von > -1 && bis > von, 'scroll path not found');
    let teil = js.slice(von, bis);

    const nQ = count(/document\.querySelector\(/g, teil);
    const nQA = count(/document\.querySelectorAll\(/g, teil);
    must(nQ === 22 && nQA === 5, 'expected 22 querySelector + 5 querySelectorAll in the scroll path, got ' + nQ + ' + ' + nQA);
    teil = teil.replace(/document\.querySelectorAll\(/g, 'this._qa(')
               .replace(/document\.querySelector\(/g, 'this._q(');

    // b) Höhen nur bei geänderter Bildschirmhöhe messen
    const hp = 'p = Math.min(1, Math.max(0, -hr.top / Math.max(1, hr.height - hpin.offsetHeight)));';
    must(teil.indexOf(hp) > -1, 'hero pin height read not found');
    teil = teil.replace(hp, 'p = Math.min(1, Math.max(0, -hr.top / Math.max(1, hr.height - this._h(hpin, vh))));');
    const gh = 'const span = r.height - (grid ? grid.offsetHeight : vh);';
    must(teil.indexOf(gh) > -1, 'areas grid height read not found');
    teil = teil.replace(gh, 'const span = r.height - (grid ? this._h(grid, vh) : vh);');

    // c) Parallax: erst messen, dann schreiben
    const px = "    this._qa('[data-px]').forEach((el) => {\n" +
      '      const r = el.getBoundingClientRect();\n' +
      '      if (r.bottom < -200 || r.top > vh + 200) return;\n' +
      '      const c = (r.top + r.height / 2) - vh / 2;\n' +
      "      el.style.transform = 'translate3d(0,' + (c * parseFloat(el.dataset.px) / 100).toFixed(1) + 'px,0)';\n" +
      '    });';
    must(teil.indexOf(px) > -1, 'parallax loop not found');
    teil = teil.replace(px,
      "    const pxEls = this._qa('[data-px]'), pxOff = []; // HSK-PATCH 15c\n" +
      '    for (let k = 0; k < pxEls.length; k++) {\n' +
      '      const r = pxEls[k].getBoundingClientRect();\n' +
      '      pxOff[k] = (r.bottom < -200 || r.top > vh + 200) ? null\n' +
      '        : ((r.top + r.height / 2) - vh / 2) * parseFloat(pxEls[k].dataset.px) / 100;\n' +
      '    }\n' +
      '    for (let k = 0; k < pxEls.length; k++) {\n' +
      "      if (pxOff[k] !== null) pxEls[k].style.transform = 'translate3d(0,' + pxOff[k].toFixed(1) + 'px,0)';\n" +
      '    }');

    js = js.slice(0, von) +
      '  // HSK-PATCH 15a: Knoten und Höhen einmal merken statt in jedem Bild neu suchen\n' +
      '  _q(s) { const c = this._qc || (this._qc = {}); return (s in c) ? c[s] : (c[s] = document.querySelector(s)); }\n' +
      '  _qa(s) { const c = this._qac || (this._qac = {}); return (s in c) ? c[s] : (c[s] = document.querySelectorAll(s)); }\n' +
      '  // HSK-PATCH 15b: Höhen hängen nur an der Bildschirmhöhe — nur dann neu messen\n' +
      '  _h(el, vh) { const c = this._hc || (this._hc = { vh: -1, m: new Map() });\n' +
      '    if (c.vh !== vh) { c.vh = vh; c.m = new Map(); }\n' +
      '    if (!c.m.has(el)) c.m.set(el, el.offsetHeight);\n' +
      '    return c.m.get(el); }\n' +
      teil + js.slice(bis);
  }

  // 25) Werte, die sich fast nie ändern, wurden in jedem Bild geschrieben
  //     (Leiste ein/aus, Fortschrittstext, Fortschrittsbalken). Jeder
  //     Schreibvorgang macht die nächste Messung zu einem neuen Layout.
  patch("    if (scrl) scrl.textContent = 'SCRL ' + String(Math.round(prog * 100)).padStart(2, '0') + '%';",
        "    if (scrl) { const s = 'SCRL ' + String(Math.round(prog * 100)).padStart(2, '0') + '%'; if (this._scrl !== s) { this._scrl = s; scrl.textContent = s; } } // HSK-PATCH 25",
        'scrl guard');
  patch("    if (mbar) { const on = y > vh * 0.7; mbar.style.transform = on ? 'translate3d(0,0,0)' : 'translate3d(0,110%,0)'; mbar.style.transition = 'transform .5s cubic-bezier(.16,1,.3,1)'; }",
        "    if (mbar) { const on = y > vh * 0.7; if (this._mbarOn !== on) { this._mbarOn = on; mbar.style.transform = on ? 'translate3d(0,0,0)' : 'translate3d(0,110%,0)'; mbar.style.transition = 'transform .5s cubic-bezier(.16,1,.3,1)'; } } // HSK-PATCH 25b",
        'mbar guard');
  patch("    if (bar) bar.style.transform = 'scaleX(' + prog.toFixed(4) + ')';",
        "    if (bar) { const t = 'scaleX(' + prog.toFixed(4) + ')'; if (this._bar !== t) { this._bar = t; bar.style.transform = t; } } // HSK-PATCH 25c",
        'progress guard');

  // 29) heroFx und wipeFx schrieben in JEDEM Bild ihre Werte — auch dort, wo
  //     sich nichts mehr ändert. Unterhalb des Hero steht p dauerhaft auf 1,
  //     trotzdem gingen sechs Stil-Zuweisungen plus ein Filter-Wechsel raus;
  //     dasselbe beim Vorhang mit clip-path und vier Wort-Verschiebungen.
  //     Ein Filter-Wechsel und ein clip-path zwingen den Browser jedes Mal zum
  //     Neuzeichnen. Jetzt wird nur gerechnet, wenn sich der Fortschritt
  //     geändert hat. Am Bild ändert das nichts — dieselben Werte, nur nicht
  //     mehr doppelt.
  patch("  heroFx(p) {\n    const m = this._mobile;",
        "  heroFx(p) {\n" +
        "    const schl = p + '|' + this._mobile; // HSK-PATCH 29\n" +
        "    if (this._heroP === schl) return;\n" +
        "    this._heroP = schl;\n" +
        "    const m = this._mobile;", 'heroFx guard');
  patch("    if (logo) logo.style.filter = p > (m ? 0.25 : 0.5) ? 'none' : 'brightness(0) invert(1)';",
        "    if (logo) { const f = p > (m ? 0.25 : 0.5) ? 'none' : 'brightness(0) invert(1)'; if (this._logoF !== f) { this._logoF = f; logo.style.filter = f; } } // HSK-PATCH 29b",
        'logo filter guard');
  patch("    const q = 1 - Math.pow(1 - p, 2);\n    const words =",
        "    const q = 1 - Math.pow(1 - p, 2);\n" +
        "    const wschl = p + '|' + this._mobile; // HSK-PATCH 30\n" +
        "    if (this._wipeP === wschl) return;\n" +
        "    this._wipeP = wschl;\n" +
        "    const words =", 'wipeFx guard');

  // 31) `document.documentElement.scrollHeight` stand in jedem Bild im Weg: die
  //     Messung zwingt den Browser zu einem neuen Layout, nur damit der
  //     Fortschrittsbalken auf vier Nachkommastellen genau ist. Die Seitenhöhe
  //     ändert sich fast nie — jetzt höchstens viermal je Sekunde gemessen und
  //     sofort, wenn sich die Bildschirmhöhe ändert.
  patch("    const total = Math.max(1, document.documentElement.scrollHeight - vh);",
        "    const jetzt = performance.now(); // HSK-PATCH 31\n" +
        "    if (!this._docH || this._docVh !== vh || jetzt - this._docAt > 250) {\n" +
        "      this._docH = document.documentElement.scrollHeight; this._docVh = vh; this._docAt = jetzt;\n" +
        "    }\n" +
        "    const total = Math.max(1, this._docH - vh);", 'doc height cache');

  // 32) Erst alle Messungen, dann alle Schreibvorgaenge.
  //     sync() schrieb den Fortschrittsbalken, mass danach den Hero, schrieb
  //     den Hero, mass danach den Parallax, schrieb ihn, mass die Bereiche,
  //     mass den Vorhang. Jede Messung nach einem Schreibvorgang zwingt den
  //     Browser zu einem neuen Layout — vier Stueck je Bild. Jetzt liegen alle
  //     Messungen vorn: ein Layout je Bild statt vier. Die Werte sind
  //     dieselben, nur in anderer Reihenfolge geholt.
  patch("    const scrl = this._q('[data-scrl]');",
        "    // HSK-PATCH 32: alle Messungen zuerst\n" +
        "    const hsec = this._q('[data-hero-sec]'), hpin = this._q('[data-hero-pin]');\n" +
        "    const hr = (hsec && hpin) ? hsec.getBoundingClientRect() : null;\n" +
        "    const asec = this._q('[data-areas]'), ar = asec ? asec.getBoundingClientRect() : null;\n" +
        "    const esec = this._q('[data-eq]'), er = esec ? esec.getBoundingClientRect() : null;\n" +
        "    const pxEls = this._qa('[data-px]'), pxOff = [];\n" +
        "    for (let k = 0; k < pxEls.length; k++) {\n" +
        "      const pr = pxEls[k].getBoundingClientRect();\n" +
        "      pxOff[k] = (pr.bottom < -200 || pr.top > vh + 200) ? null\n" +
        "        : ((pr.top + pr.height / 2) - vh / 2) * parseFloat(pxEls[k].dataset.px) / 100;\n" +
        "    }\n" +
        "    const scrl = this._q('[data-scrl]');", 'sync reads first');
  patch("    const hsec = this._q('[data-hero-sec]'), hpin = this._q('[data-hero-pin]');\n    let p = Math.min(1, Math.max(0, y / vh));\n    if (hsec && hpin) { const hr = hsec.getBoundingClientRect(); p = Math.min(1, Math.max(0, -hr.top / Math.max(1, hr.height - this._h(hpin, vh)))); }",
        "    let p = Math.min(1, Math.max(0, y / vh));\n" +
        "    if (hr) p = Math.min(1, Math.max(0, -hr.top / Math.max(1, hr.height - this._h(hpin, vh))));", 'hero uses hoisted rect');
  patch("    const pxEls = this._qa('[data-px]'), pxOff = []; // HSK-PATCH 15c\n    for (let k = 0; k < pxEls.length; k++) {\n      const r = pxEls[k].getBoundingClientRect();\n      pxOff[k] = (r.bottom < -200 || r.top > vh + 200) ? null\n        : ((r.top + r.height / 2) - vh / 2) * parseFloat(pxEls[k].dataset.px) / 100;\n    }\n    for (let k = 0; k < pxEls.length; k++) {",
        "    for (let k = 0; k < pxEls.length; k++) {", 'parallax write only');
  patch("    this.areasFx(vh);\n    this.wipeFx(vh);",
        "    this.areasFx(vh, ar);\n    this.wipeFx(vh, er);", 'pass rects');
  patch("  areasFx(vh) {", "  areasFx(vh, rIn) {", 'areasFx signature');
  patch("    const r = sec.getBoundingClientRect();\n    // HSK-PATCH 11", "    const r = rIn || sec.getBoundingClientRect();\n    // HSK-PATCH 11", 'areasFx rect');
  patch("  wipeFx(vh) {", "  wipeFx(vh, rIn) {", 'wipeFx signature');
  patch("    if (!sec || !w) return;\n    const r = sec.getBoundingClientRect();", "    if (!sec || !w) return;\n    const r = rIn || sec.getBoundingClientRect();", 'wipeFx rect');

  // 33) pinFx prueft, ob `position:sticky` ueberhaupt greift, und mass dafuer in
  //     JEDEM Bild zwei Rechtecke — solange, bis eine Klebesektion den ganzen
  //     Bildschirm fuellt und die Frage beantwortet ist. Die beiden Rechtecke
  //     liegen oben in sync() bereits vor; sie werden jetzt durchgereicht.
  //     Steht die Antwort (auf allen heutigen Browsern: sticky greift), macht
  //     pinFx gar nichts mehr.
  patch("    this.pinFx(vh);", "    this.pinFx(vh, hr, ar); // HSK-PATCH 33", 'pinFx call');
  patch("  pinFx(vh) {", "  pinFx(vh, hr, ar) {", 'pinFx signature');
  patch("    if (this._stickyBroken === undefined) {\n      for (const g of groups) {\n        if (g[2] !== 'top') continue;\n        const sec = this._q(g[0]), pin = this._q(g[1]);\n        if (!sec || !pin) continue;\n        const s = sec.getBoundingClientRect();\n        if (s.top < -40 && s.bottom > vh + 40) { this._stickyBroken = Math.abs(pin.getBoundingClientRect().top - s.top) < 2; break; }\n      }\n    }",
        "    if (this._stickyBroken === undefined) { // HSK-PATCH 33b\n" +
        "      const paare = [[hr, this._q('[data-hero-pin]')], [ar, this._q('[data-areas-grid]')]];\n" +
        "      for (const pa of paare) {\n" +
        "        const s = pa[0], pin = pa[1];\n" +
        "        if (!s || !pin) continue;\n" +
        "        if (s.top < -40 && s.bottom > vh + 40) { this._stickyBroken = Math.abs(pin.getBoundingClientRect().top - s.top) < 2; break; }\n" +
        "      }\n" +
        "    }", 'pinFx detection');
  patch("jetzt - this._docAt > 250", "jetzt - this._docAt > 500", 'doc height interval');

  // 42) Öffnungsstatus in der Schreibweise des Google-Profils
  patch("statusText: open ? 'JETZT GEÖFFNET · BIS 24 UHR' : 'GESCHLOSSEN · ÖFFNET 06 UHR',", "statusText: open ? 'JETZT GEÖFFNET · BIS 00:00 UHR' : 'GESCHLOSSEN · ÖFFNET 06:00 UHR', // HSK-PATCH 42", 'status hours');
  // 40) Preise am Handy früher zeigen: vorher blieb die rote Fläche bis 94 % Breite leer
  patch("(p - (0.42 + i * 0.09)) / 0.3)", "(p - (0.28 + i * 0.07)) / 0.28)", 'wipe words earlier');
  patch("(p - 0.78) / 0.2))); sub.style.pointerEvents = p > 0.88 ? '' : 'none'; } // HSK-PATCH 36", "(p - 0.58) / 0.2))); sub.style.pointerEvents = p > 0.72 ? '' : 'none'; } // HSK-PATCH 36 + HSK-PATCH 40", 'wipe prices earlier');
  // 41) Wer den Film im Hero anhält, will auch in den drei Bereichen Ruhe: dort bleibt das Foto
  patch("      if (on) { if (!v.getAttribute('src'))", "      if (on && !(this._mobile && this.reel && this.reel.userPaused)) { if (!v.getAttribute('src')) /* HSK-PATCH 41 */", 'areasFx user pause');
  // 39) Handy: die letzte Bildschirmhöhe der Bereiche gehört dem roten Vorhang, der sich
  //     darüberzieht (site.css „Handy schlank"). Die drei Bereiche teilen sich nur den Rest,
  //     und sobald der Vorhang ganz zu ist, läuft dahinter kein Film mehr.
  patch("    const span = r.height - (grid ? this._h(grid, vh) : vh);", "    const span = r.height - (grid ? this._h(grid, vh) : vh) - (this._mobile ? vh : 0); // HSK-PATCH 39", 'areasFx curtain');
  patch("        const span = sec.offsetHeight - vh;", "        const span = sec.offsetHeight - vh * (window.innerWidth <= 900 ? 2 : 1); // HSK-PATCH 39b", 'goArea curtain');
  patch("    if (r.top > vh || r.bottom < 0) {", "    if (r.top > vh || r.bottom < (this._mobile ? vh + 1 : 0)) { // HSK-PATCH 39c", 'areasFx covered');

  must(count(/HSK-PATCH/g, js) === 44, 'expected 44 HSK-PATCH markers, got ' + count(/HSK-PATCH/g, js));
  return js;
}

function writeSiteJs(logicJs) {
  must(!/chaos20140\.github\.io/.test(patchLogic(logicJs)), 'live URL left in logic');
  const js = `/* HSK Performance Center — Seitenlogik.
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

${patchLogic(logicJs).trim().replace(/^/gm, '  ')}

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
  var FORM_MODE = ${JSON.stringify(FORM_MODE)};
  var WOMIT = ${JSON.stringify(WOMIT)};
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
    ].join('\\r\\n');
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
`;
  fs.mkdirSync(path.join(OUT, 'assets', 'js'), { recursive: true });
  fs.writeFileSync(path.join(OUT, 'assets', 'js', 'site.js'), js, 'utf8');
}

/* ============================================== statische Nebendateien === */

function buildStatic(pages) {
  const base = CANONICAL.replace(/\/$/, '');

  fs.writeFileSync(path.join(OUT, 'site.webmanifest'), JSON.stringify({
    name: 'HSK Performance Center',
    short_name: 'HSK',
    description: 'Dein Fitnessstudio in Brilon, vom ersten Schritt an.',
    lang: 'de',
    start_url: './',
    scope: './',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#050506',
    theme_color: '#050506',
    icons: [
      { src: 'assets/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
      { src: 'assets/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }
    ]
  }, null, 2), 'utf8');

  fs.writeFileSync(path.join(OUT, 'robots.txt'),
    'User-agent: *\nAllow: /\nDisallow: /build/\nDisallow: /src/\n\nSitemap: ' + base + '/sitemap.xml\n', 'utf8');

  // lastmod bewusst weggelassen: ein falsches Datum ist schlimmer als keins
  const urls = pages.filter(p => !p.noindex).map(p =>
    '  <url><loc>' + base + '/' + (p.file === 'index.html' ? '' : p.file) + '</loc><priority>' + (p.file === 'index.html' ? '1.0' : '0.7') + '</priority></url>');
  fs.writeFileSync(path.join(OUT, 'sitemap.xml'),
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls.join('\n') + '\n</urlset>\n', 'utf8');

  const notFound = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'; img-src 'self'; font-src 'self'; object-src 'none'">
<title>Seite nicht gefunden — HSK Performance Center</title>
<meta name="robots" content="noindex,follow">
<meta name="theme-color" content="#050506">
<link rel="icon" type="image/svg+xml" href="${BASE}assets/favicon.svg">
<style>
/* Pfade absolut: GitHub Pages liefert diese Seite unter jeder Fehl-URL aus, auch tief verschachtelt */
@font-face{font-family:'Big Shoulders Display';font-weight:100 900;font-display:swap;src:url(${BASE}assets/fonts/big-shoulders-display-normal-100_900.woff2) format('woff2')}
@font-face{font-family:'IBM Plex Mono';font-weight:400;font-display:swap;src:url(${BASE}assets/fonts/ibm-plex-mono-normal-400.woff2) format('woff2')}
@font-face{font-family:'Schibsted Grotesk';font-weight:400 900;font-display:swap;src:url(${BASE}assets/fonts/schibsted-grotesk-normal-400_900.woff2) format('woff2')}
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:#050506;color:#F2EFEA;font-family:'Schibsted Grotesk',system-ui,sans-serif;-webkit-font-smoothing:antialiased}
main{position:relative;min-height:100vh;min-height:100svh;display:flex;flex-direction:column;justify-content:flex-end;padding:clamp(28px,6vw,80px);overflow:hidden}
.bg{position:absolute;inset:0;background:url(${BASE}assets/cine-rise-poster.jpg) center/cover no-repeat;opacity:.22}
.veil{position:absolute;inset:0;background:linear-gradient(180deg,rgba(5,5,6,.4) 0%,rgba(5,5,6,.95) 100%)}
.in{position:relative;display:flex;flex-direction:column;gap:22px;max-width:1500px;margin:0 auto;width:100%}
.eyebrow{display:flex;align-items:center;gap:14px;font-family:'IBM Plex Mono',monospace;font-size:11px;letter-spacing:.26em;color:#9A9AA2}
.eyebrow span{display:block;width:28px;height:1px;background:#E10600}
h1{margin:0;font-family:'Big Shoulders Display',Impact,sans-serif;font-weight:900;font-size:clamp(90px,22vw,320px);line-height:.84;text-transform:uppercase}
h1 em{font-style:normal;color:#E10600}
p{margin:0;max-width:52ch;font-size:clamp(15px,1.15vw,18px);line-height:1.7;color:#C4C4CA;text-wrap:pretty}
a{display:inline-flex;align-items:center;gap:12px;align-self:flex-start;background:#E10600;color:#fff;padding:17px 28px;text-decoration:none;font-family:'IBM Plex Mono',monospace;font-size:11.5px;letter-spacing:.2em;text-transform:uppercase;font-weight:500;transition:background .3s,color .3s}
a:hover{background:#F2EFEA;color:#050506}
</style>
</head>
<body>
<main>
  <div class="bg"></div><div class="veil"></div>
  <div class="in">
    <div class="eyebrow"><span></span>FEHLER 404 — SEITE NICHT GEFUNDEN</div>
    <h1>Nicht<em>.</em> Hier<em>.</em></h1>
    <p>Diese Seite gibt es nicht — vielleicht ein alter Link oder ein Tippfehler. Die Halle steht aber noch: Strackestraße 22, täglich 06:00–00:00 Uhr.</p>
    <a href="${BASE}">Zur Startseite <span aria-hidden="true">→</span></a>
  </div>
</main>
</body>
</html>
`;
  fs.writeFileSync(path.join(OUT, '404.html'), notFound, 'utf8');
  fs.writeFileSync(path.join(OUT, '.nojekyll'), '', 'utf8');
}

build();
