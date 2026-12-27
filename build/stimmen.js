/* Google-Bewertungen auf der Startseite (Abschnitt Haltung).

   REGELN
   - Nur echte Rezensionen, Wort für Wort. Kürzen nur am Anfang oder Ende, nie den Sinn ändern.
     Weggelassene Emojis sind in Ordnung.
   - Vor dem Veröffentlichen fragt Steve die Person kurz. Name so, wie sie ihn erlaubt.
   - `note`, `anzahl` und `stand` immer zusammen ändern, wenn jemand bei Google nachgesehen hat.
   - Keine Sterne in die strukturierten Daten: Google wertet Eigenlob dort als Verstoß.
   - Der Hinweis unter den Stimmen ist Pflicht (§ 5b Abs. 3 UWG: sagen, ob Bewertungen geprüft sind). */
module.exports = {
  note: '5,0',
  anzahl: 185,
  stand: 'Dezember 2026',
  link: 'https://www.google.com/maps?cid=14872466330366572208',
  stimmen: [
    { text: 'Ich hätte nie gedacht, dass ich mal freiwillig und sogar gerne ins Fitnessstudio gehe!', name: 'M. K.' },
  ],
};
