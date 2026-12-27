/* Texte der Startseite, die vom Design-Original abweichen (Runde 13, 23.12.2026).
   Ziel: Anfängerinnen und Anfänger, besonders Frauen, sollen sich angesprochen
   und gut aufgehoben fühlen.

   Jeder Eintrag: [Originaltext, neuer Text, erwartete Anzahl im Original].
   Stimmt die Anzahl nicht, bricht der Build ab. Die Zeichenketten sind so lang
   gewählt, dass sie nur die gemeinte Stelle treffen.
   Regel: nur Angebote nennen, die es wirklich gibt.
   <span data-hide-m> = dieser Teil des Satzes erscheint nur am Computer (Runde 14). Der Satz
   muss auch ohne ihn stimmen. */
module.exports.START = [
  // ---- Hero. Titel seit 27.12.2026 mit Namen statt „Kein Studio. Ein Center.". Die Zeile
  // „Brilon — seit 2001" entfällt: der Ort steht im Titel, und 2001 gilt für Steve, nicht fürs Studio
  ['<div style="display:flex;align-items:center;gap:14px;font-family:\'IBM Plex Mono\',monospace;font-size:11px;letter-spacing:.26em;color:#050506;animation:hs-in .9s cubic-bezier(.16,1,.3,1) 2.35s both"><span style="display:block;width:28px;height:1px;background:#050506"></span>BRILON — SEIT 2001</div>', '', 1],
  ['<span style="display:block;overflow:hidden"><span style="display:block;animation:hs-rise 1.1s cubic-bezier(.16,1,.3,1) 2.4s both">Kein Studio.</span></span>',
   '<span data-hero-name style="display:block;overflow:hidden"><span style="display:block;animation:hs-rise 1.1s cubic-bezier(.16,1,.3,1) 2.4s both">HSK Performance Center.</span></span><span style="display:block;overflow:hidden"><span style="display:block;animation:hs-rise 1.1s cubic-bezier(.16,1,.3,1) 2.5s both">Dein Studio</span></span>', 1],
  ['<span style="display:block;overflow:hidden"><span style="display:block;animation:hs-rise 1.1s cubic-bezier(.16,1,.3,1) 2.55s both">Ein Center.</span></span>',
   '<span style="display:block;overflow:hidden"><span style="display:block;animation:hs-rise 1.1s cubic-bezier(.16,1,.3,1) 2.62s both">in Brilon.</span></span>', 1],
  ['Krafttraining, Personal Training und echte Betreuung. Kein Vertragsdruck, keine Warteschlange, kein Verkaufsgespräch beim Reinkommen.',
   'Ob erster Tag oder zehntes Jahr: Hier bekommst du echte Betreuung<span data-hide-m>, einen Plan, der zu dir passt, und die Zeit, die du brauchst</span>.', 1],

  // Zeitangabe auf dem Hero-Film: „Täglich 06–24." bleibt in einer Zeile
  ['</span> Täglich 06–24<span style="color:#E10600">.</span></div>', '</span> <span style="white-space:nowrap">Täglich 06–24<span style="color:#E10600">.</span></span></div>', 1],

  // ---- 02 Haltung: nur das Laufband kommt noch aus dem Design (build/start/haltung.html)
  ['Equipment mit Anspruch', 'In deinem Tempo', 4],
  ['Atmosphäre, die trägt', 'Willkommen ab Tag eins', 4],

  // ---- 03 Trainingsbereiche (die Texte dürfen aufgeklappt höchstens 160 px hoch sein)
  ['Drei Flächen.<br>Ein Anspruch.', 'Drei Flächen.<br>Dein Tempo.', 1],
  ['Grundübungen, Maschinen, Kabelzüge, saubere Progression. Für Aufbau, Wettkampf oder einfach dafür, stärker zu werden.',
   'Geräte, Kabelzüge und freie Gewichte. <span data-hide-m>Wir zeigen dir die Technik in Ruhe. </span>Für mehr Kraft im Alltag.', 1],
  ['Eigene Sprint- und Sledbahn, Schlitten, Kettlebells und freie Fläche. Athletik statt Zirkeltraining nach Stoppuhr.',
   'Eigene Sprintbahn, Kettlebells und viel freie Fläche.<span data-hide-m> Für mehr Beweglichkeit, Stabilität und Koordination.</span>', 1],
  ['transition:color .4s ease">Conditioning</div>', 'transition:color .4s ease">Ausdauer</div>', 1],
  ['Laufbänder, Ski Erg, Rudergerät und Air Bike. Kurz, hart, und danach ist Schluss.',
   'Laufbänder, Rudergerät, Ski Erg und Air Bike.<span data-hide-m> Zum Warmwerden, zum Abschalten oder für mehr Kondition.</span>', 1],
  ['<img src="assets/p-cardio.jpg" alt="Conditioning"', '<img src="assets/p-cardio.jpg" alt="Laufbänder im Ausdauerbereich"', 1],
  // Der Bühnenfilm „Kreuzheben" (schwere Stange, breite Unterarme) ist genau das
  // Bild, das abschreckt. Stattdessen der Blick auf die Geräte.
  ['assets/cine-lift.mp4', 'assets/v-mirror.mp4', 1],
  ['<span data-area-label>03 / 10 — KREUZHEBEN</span>', '<span data-area-label>03 / 10 — GERÄTE</span>', 1],

  // ---- 04 Ausstattung
  ['Kein Standard<wbr>sortiment<span style="color:#E10600">.</span>', 'Alles da<span style="color:#E10600">.</span> Nichts muss<span style="color:#E10600">.</span>', 1],
  ['Kurzhanteln bis 70&nbsp;kg, Lifting-Plattformen, Competition Plates und eine eigene Sprintbahn. Beim Hover läuft der Clip.',
   'Vom geführten Gerät bis zur eigenen Sprintbahn. Du musst nichts davon kennen: Wir zeigen dir, was zu deinem Ziel passt und wie es funktioniert.', 1],
  ['>Sprint &amp; Sled</h3>', '>Sprintbahn</h3>', 1],
  ['Eigene Kunstrasenbahn mit Markierung für Sprints, Schlitten und Prowler.',
   'Eigene Kunstrasenbahn mit Markierung. Zum Sprinten, für Ausfallschritte oder einfach zum Warmwerden.', 1],
  ['Reißen, Stoßen, Kreuzheben. Chalk ist ausdrücklich erlaubt.',
   'Viel Platz und fester Boden für Übungen mit der Langhantel. Die Technik lernst du Schritt für Schritt.', 1],
  ['>Competition Plates</h3>', '>Hantelscheiben</h3>', 1],
  ['<img src="assets/eq-plates.jpg" alt="Competition Plates"', '<img src="assets/eq-plates.jpg" alt="Hantelscheiben im Ständer"', 1],
  ['Kalibrierte Scheiben und Deadlift Jacks für ernsthafte Lasten.',
   'Kalibrierte Scheiben, auf die Verlass ist, vom ersten Versuch bis zum Wettkampf.', 1],
  ['Mehrere Stationen. Kein Anstehen für den Grundübungsblock.',
   'Mehrere Stationen, damit niemand anstehen muss. Auch zum Üben mit der leeren Stange genau richtig.', 1],
  ['assets/cine-grip.mp4', 'assets/m-racks.mp4', 1], // Karte „Racks & Cages": der Clip zeigt die Racks
  ['>Spezialmaschinen</h3>', '>Geführte Geräte</h3>', 1],
  ['<img src="assets/eq-machines.jpg" alt="Spezialmaschinen"', '<img src="assets/eq-machines.jpg" alt="Geräte für Beine, Rücken und Brust"', 1],
  ['Ausgewählte Geräte für Beine, Rücken und Brust — kein Standardsortiment.',
   'Für Beine, Rücken und Brust. Ideal für den Einstieg, weil das Gerät die Bewegung vorgibt.', 1],
  ['<img src="assets/eq-treadmill.jpg" alt="Conditioning"', '<img src="assets/eq-treadmill.jpg" alt="Laufband"', 1],
  ['Laufbänder, Ski Erg, Rudergerät, Air Bike und Kettlebells.', 'Laufbänder, Ski Erg, Rudergerät und Air Bike. Zum Warmwerden oder für mehr Kondition.', 1],
  ['assets/v-kettle.mp4', 'assets/v-treadmill.mp4', 1],
  ['text-transform:uppercase">Conditioning</h3>', 'text-transform:uppercase">Ausdauer</h3>', 1],

  // ---- 05 Preise (der Block läuft auch auf preise.html)
  // Laufzeiten seit 27.12.2026 wie auf hsk.fitness/uber-uns: 24 und 12 Monate, dazu monatlich kündbar
  ['>JAHRESMITGLIEDSCHAFT<', '>MITGLIEDSCHAFT 24 MONATE<', 1],
  ['pro Monat · 12 Monate Laufzeit', 'pro Monat · 24 Monate Laufzeit', 1],
  ['>6 MONATE<', '>12 MONATE<', 1],
  ['>HALBJAHRESMITGLIEDSCHAFT<', '>MITGLIEDSCHAFT 12 MONATE<', 1],
  ['pro Monat · 6 Monate Laufzeit', 'pro Monat · 12 Monate Laufzeit', 1],
  ['>Ergebnisse statt Zufall</h3>', '>Betreuung von Anfang an</h3>', 1],
  ['Individuelle Trainingsstrategie mit klarer Progression', 'Trainingsplan, der zu dir passt und mitwächst', 1],
  ['Fokus auf Leistung, Körperkomposition und Schmerzfreiheit', 'Fokus auf Kraft, Körpergefühl und Schmerzfreiheit', 1],
  ['>Umfeld, das dich nach vorne bringt</h3>', '>Umfeld, in dem du dich wohlfühlst</h3>', 1],
  ['Leistungsorientierte Trainingsatmosphäre', 'Respektvolle Atmosphäre', 1],
  ['Community aus ambitionierten Mitgliedern', 'Einsteiger und Erfahrene nebeneinander', 1],

  // Zur Probe trainieren: nach Anruf oder zu den Beratungszeiten, nicht rund um die Uhr (27.12.2026)
  ['Probetraining ohne Termin', 'Probetraining ohne Verpflichtung', 2],
  ['Komm vorbei, sieh dir die Geräte an und trainier eine Einheit zur Probe. Ohne Termin, ohne Verpflichtung.',
   'Ruf kurz an oder komm zu den Beratungszeiten vorbei, sieh dir die Geräte an und trainier eine Einheit zur Probe. Ohne Verpflichtung.', 1],

  // ---- 08 Standort. „Rund zehn Gehminuten" stimmt nicht: Strackestraße 22 liegt
  // laut Google Maps gut 200 m Luftlinie vom Marktplatz.
  ['Rund zehn Gehminuten vom Marktplatz Brilon, am Rand der Innenstadt. Einfach reinkommen. Wir zeigen dir die Fläche und du trainierst eine Einheit zur Probe.',
   'Nur wenige Gehminuten vom Marktplatz Brilon. Komm zu den Beratungszeiten rein: Wir zeigen dir alles in Ruhe und du trainierst eine Einheit zur Probe.', 1],

  // ---- Zeiten. Öffnungszeiten in der Schreibweise des Google-Profils (06:00–00:00), Beratung nach
  // hsk.fitness/uber-uns, beides am 27.12.2026 nachgesehen. Kurz „06–24" nur im großen Hero-Satz und
  // in der Zahlenreihe. Weitere Stellen: FAQ unten, build.js, events.json, build/pages/*.html
  ['>TÄGLICH 06 — 24 UHR</span>', '>TÄGLICH 06:00–00:00 UHR</span>', 1],
  ['>Täglich 06 — 24 Uhr</span>', '>Täglich 06:00–00:00</span>', 1],
  ['Täglich 06–24 Uhr</span>', 'Täglich 06:00–00:00 Uhr</span>', 2],
  ['15:30 — 20:30', '16:00 — 20:00', 1],

  // ---- 09 Loslegen (Schlussband, auch auf den Unterseiten)
  ['Schreib kurz, was du vorhast. Wir melden uns persönlich und stimmen Probetraining und Mitgliedschaft in Ruhe ab.',
   'Schreib kurz, was du dir wünschst. Wir melden uns persönlich<span data-hide-m> und klären alles in Ruhe, auch wenn du noch nicht weißt, wo du anfangen sollst</span>.', 1],

  // ---- Fuß und Leiste
  ['Leistungsorientiertes Fitnessstudio im Hochsauerlandkreis. Qualität statt Masse.',
   'Dein Fitnessstudio in Brilon. Für den ersten Schritt und alle danach.', 1]
];

/* Navigation: [Text, Ziel]. Drei getrennte Listen, neue Punkte immer in allen prüfen. */
module.exports.NAV = {
  leiste: [['Neu hier?', 'Neu hier.dc.html'], ['Training', 'Training.dc.html'], ['Preise', 'Preise.dc.html'], ['Coaching', 'Coaching.dc.html'], ['Galerie', 'Galerie.dc.html'], ['Kontakt', '#kontakt']],
  menue: [['Neu hier?', 'Neu hier.dc.html'], ['Training', 'Training.dc.html'], ['Preise', 'Preise.dc.html'], ['Coaching', 'Coaching.dc.html'], ['Galerie', 'Galerie.dc.html'], ['Termine', 'Termine.dc.html'], ['Kontakt', '#kontakt']],
  fuss: [['Neu hier?', 'Neu hier.dc.html'], ['Training', 'Training.dc.html'], ['Preise', 'Preise.dc.html'], ['Fragen', 'Neu hier.dc.html#faq'], ['Partner', 'Preise.dc.html#partner'], ['Standort', '#kontakt']]
};

/* Alle Fragen stehen auf neu-hier.html. „true" am Ende: auch auf der Startseite
   (dort genau drei). Das Markup einer Zeile kommt aus dem Design. */
module.exports.FAQ = [
  ['Ich habe noch nie trainiert. Bin ich hier richtig?',
   'Ja, genau richtig. Du bekommst eine persönliche Einweisung und einen Plan, der zu deinem Stand passt. Vorkenntnisse brauchst du keine, und fit sein musst du vorher auch nicht.', true],
  ['Fühle ich mich hier auch als Frau wohl?',
   'Das ist uns wichtig. Bei uns geht es respektvoll zu, niemand wird angestarrt oder ungefragt belehrt. Wenn du vor dem ersten Mal unsicher bist, ruf kurz an oder komm zu den Beratungszeiten. Dann nehmen wir uns Zeit für dich.'],
  ['Kann ich das Studio vorher testen?',
   'Ja. Ruf kurz an oder komm zu den Beratungszeiten vorbei. Wir zeigen dir alles und du trainierst eine Einheit zur Probe, ohne Verpflichtung.', true],
  ['Was brauche ich für das erste Training?',
   'Bequeme Sportsachen, saubere Schuhe und ein Handtuch reichen. Umkleiden und Duschen haben wir da.', true],
  ['Brauche ich für das Training einen Termin?',
   'Zum Trainieren nicht. Für ein ausführliches Beratungs- oder Coachinggespräch ist ein Anruf vorab sinnvoll.'],
  ['Wann habt ihr geöffnet?',
   'Täglich 06:00–00:00 Uhr, auch samstags und sonntags.'],
  ['Kann ich als Gast trainieren?',
   'Ja, das geht unkompliziert. Die Tageskarte gibt es vor Ort, bitte Bargeld mitbringen. Wellhub-Mitglieder trainieren ab dem Silver-Paket.'],
  ['Wo kann ich parken?',
   'Kostenfrei auf dem Parkdeck beim Chinarestaurant, Einfahrt Kirchenstraße. Direkt vor der Tür geht es auch, dort allerdings zeitlich begrenzt. Zum Marktplatz sind es nur wenige Gehminuten.']
];
