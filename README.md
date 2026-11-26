# Best Moment Of

Een eigen spelavond-show voor oudejaarsavond: jij presenteert op de tv, je vrienden spelen mee op hun telefoon. Met Momo als host.

**Openen:** https://bobber1846272.github.io/Best-moments-off/

## De vier schermen

| Scherm | Waarvoor | Waar |
|---|---|---|
| **Ontwerp** | Rondes, vragen, minigames, tekenwoorden en de finale-momenten maken. Ook het thema en de showeffecten kiezen. | Laptop |
| **Spelleider** | De motor van de show: loopt vanzelf door (of klik zelf met de spatiebalk), spelers en punten beheren en effecten afvuren. | Laptop |
| **Presentatie** | Wat iedereen op de tv ziet. Open je vanuit de spelleider met “Presentatiescherm openen”. | Tv (via HDMI) |
| **Telefoon** | Meedoen via de QR-code: antwoorden, stemmen, schudden, tekenen en je eigen score zien. | Telefoons |

## Zo speel je

1. Open de site op je laptop en klik op **Nieuwe show** (je begint met een voorbeeld dat je kunt aanpassen).
2. Klik op **Show starten**. Klik daarna op **Presentatiescherm openen**, sleep dat venster naar de tv en klik op **Start presentatie**.
3. Vrienden scannen de QR-code op de tv.
4. Klik op het tv-scherm op **Start de show**. Daarna loopt alles vanzelf: Momo praat, vragen sluiten als iedereen heeft geantwoord of de tijd om is, en de show gaat door naar de uitslag en de volgende vraag. Niemand hoeft goed of fout te keuren. Wil je zelf bepalen wanneer het verder gaat, zet dan **Automatisch** uit en klik door met de spatiebalk of **Volgende**.
   In de lobby wacht de show tot er iemand meedoet en er 20 seconden niemand nieuw bijkomt. Bij de buzzerronde wint wie het goede antwoord als eerste intypt (iedereen heeft 3 kansen).

## Rondes

- **Quiz**: meerkeuze of getal raden. Snel en goed geeft meer punten.
- **Wie van ons…?**: iedereen kiest een speler. Wie met de meerderheid meestemt, scoort.
- **Raad de hit**: zet een geluidsfragment bij de vraag.
- **Minigames**: shake de fles, snelste tikker en een reactietest.
- **Teken het**: één speler tekent op de telefoon, de rest raadt.
- **Finale**: momenten van het jaar kijken (foto of video), stemmen en de envelop. De hoofdrol van het winnende moment krijgt een bonus, net als iedereen die erop stemde.

## Momenten laten insturen (finale)

Rond eind december kun je vrienden een link sturen waarmee ze hun beste moment van het jaar insturen (foto of video, met titel, hoofdrolspeler en verhaal). Dit draait op de eigen Supabase-server van Sparkapps (`api.sparkapps.nl`).

**Eén keer instellen:** open Supabase Studio op de server → SQL Editor → New query, plak de inhoud van `supabase/inzendingen.sql` en klik op Run.

**Gebruiken:** Ontwerp → Finale → *Maak een inzendlink*. Deel de link of QR-code in de groepsapp. Bij elke inzending klik je op *In de finale* om hem mee te laten doen; de foto of video wordt dan naar je laptop gehaald. Met *Insturen staat open* zet je het insturen dicht als je klaar bent.

Video's mogen maximaal 50 MB zijn. Foto's worden op de telefoon eerst verkleind.

## Showeffecten

Thema's (Glamour, Après-ski, Disco, Tropisch, Luxe), toneelgordijnen, spotlights, lichtflitsen, confetti, vuurwerk, geluidseffecten, verschillende overgangen tussen schermen en aftellen naar middernacht. Vanuit de spelleider vuur je ze ook los af (applaus, tromgeroffel, boe, gordijn dicht…) en kun je Momo alles laten zeggen.

## Goed om te weten

- Je shows staan in de browser van je laptop. Maak een reservekopie met **Opslaan als bestand** (daar zitten de foto's en video's ook in).
- Gebruik dezelfde browser voor de spelleider en de presentatie (Chrome of Edge werkt het best).
- De live verbinding loopt via een gratis openbare server. Er zijn geen accounts nodig. Lukt de verbinding niet, dan probeert de app vanzelf een andere server.
