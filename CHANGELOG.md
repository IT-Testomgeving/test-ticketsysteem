# Wijzigingen

Nieuwe versie uitbrengen: voeg bovenaan een sectie `## 1.x.y – datum` toe en voeg die samen in
`main`. GitHub maakt dan zelf de tag `v1.x.y` en de release (zie .github/workflows/release.yml).

## 1.41.0 – 24 december 2026

Animaties.

Kort (0,15 tot 0,25 seconde) en alleen om te laten zien wat er verandert. Wie "Beperk beweging" aan heeft op iPhone, Android of Windows krijgt geen animaties.

- Een ticket schuift van rechts in beeld en weer weg bij sluiten.
- Een ticket dat net is gewijzigd (status, oppakken, toewijzen, of door een collega) licht kort geel op in de lijst.
- Een verwijderd ticket klapt rustig dicht in plaats van weg te springen.
- Bij oppakken schuift de gele streep erin; na het vegen veert de kaart terug.
- Het gele streepje onder de tabbladen van een ticket en in de balk onderin schuift mee.
- Meldingen ("Opgeslagen", fouten, Ongedaan maken) verschijnen rustig; de statuskeuze na het vegen schuift van onderen op.
- Tijdens het laden zie je grijze vlakken in de vorm van de lijst in plaats van "Laden…".
- Ticketlijst op de computer: de keuzelijsten voor status en toewijzing zijn niet meer zo smal dat de tekst wegvalt, en de deadline is korter (zonder het woord "Deadline").

## 1.40.0 – 24 december 2026

Rustiger ontwerp en een echte telefoon-app.

- Meer lucht: panelen, tabellen en blokken hebben meer ruimte, koppen staan los van de inhoud en de regelafstand is iets groter.
- Telefoon: tickets zijn losse kaarten op de achtergrond; de gele streep van jouw tickets heeft ruimte, de tekst plakt er niet meer tegenaan.
- Telefoon: vaste balk onderin met Start, Tickets, Mijn (met aantal), Agenda en Menu, plus een ronde + knop voor een nieuw ticket.
- Telefoon: vegen op een ticket. Naar links = oppakken (aan jou en In behandeling, met Ongedaan maken), naar rechts = status kiezen.
- Telefoon: een ticket opent als volledig scherm met tabbladen Info, Reacties, Werk (werkbonnen, checklist, timer, uren) en Meer (bezoeken, apparaten, koppelingen, bijlagen).
- Meldingen "Ongedaan maken" staan op de telefoon boven de balk onderin.

## 1.39.0 – 24 december 2026

iPhone: geen waas meer aan de bovenkant.

- De bovenrand van Safari en van de geïnstalleerde app heeft nu dezelfde kleur als de witte bovenbalk (in donkere modus de donkere kleur). Eerder was die rand donkerblauw, wat op de iPhone een waas gaf boven de witte balk.
- De statusbalk van de geïnstalleerde app (klok, batterij) heeft nu donkere tekst op een effen achtergrond en valt niet meer over de app heen.
- Let op: de statusbalk van de geïnstalleerde app verandert pas als je de app opnieuw op je beginscherm zet.

## 1.38.0 – 24 december 2026

Op elke telefoon de juiste grootte.

- Getest op kleine tot grote telefoons (280 tot 430 pixels breed, van vouwtelefoon en iPhone SE tot Pro Max) en liggend: niets is meer breder dan het scherm, de pagina wordt nooit uitgezoomd.
- Een telefoon die je liggend houdt, krijgt nu ook de telefoonindeling (uitschuifmenu, kaarten, grote knoppen) in plaats van de computerindeling.
- Invoervelden zijn op de telefoon minstens 16px, zodat de iPhone niet meer inzoomt als je typt. Kleine tekst is minstens 12px.
- Knoppen, menu-items, telefoonnummers, de ster en het kruisje bij labels zijn groter om aan te tikken.
- Bovenbalk op de telefoon: menu, paginanaam, zoeken en meldingen. Donkere modus en Uitloggen staan onderaan in het menu, met je naam erbij.
- Filters in de ticketlijst zitten op de telefoon achter één knop "Filters en sorteren".
- Op heel smalle schermen staan de knoppen van een ticketkaart op een eigen regel.
- Rijen met knoppen lopen door naar de volgende regel in plaats van uit het scherm; lange klantnamen in keuzelijsten passen.
- Nieuwe automatische test die alle pagina's op zeven telefoonformaten controleert.

## 1.37.0 – 24 december 2026

Telefoon: menu en schermen opgelost.

- Het menu is op de telefoon nu een uitschuifmenu: de menuknop staat linksboven in de vaste bovenbalk en blijft bereikbaar, ook als je naar beneden scrolt.
- Het menu scrolt zelf, zodat ook de onderste onderdelen (Instellingen, Auditlog) bereikbaar zijn. Sluiten met het kruisje, door ernaast te tikken of met Escape.
- In de geïnstalleerde app op de iPhone vallen de menuknop en de sluitknop van een ticket niet meer onder de notch.
- De ticketlijst is op de telefoon een lijst met kaarten in plaats van een brede tabel, en de filters staan netjes in twee kolommen. Daardoor is de pagina niet meer breder dan het scherm.
- Brede onderdelen (bord, werkdruk) scrollen binnen hun eigen blok in plaats van de hele pagina.

## 1.36.0 – 24 december 2026

Werkbon met handtekening.

- In een ticket maak je een werkbon: datum, uitgevoerde werkzaamheden, tijd, materialen en de naam van de klant.
- De klant tekent op het scherm van je telefoon, tablet of laptop (vinger, pen of muis).
- De tijd wordt meteen op het ticket geboekt (uit te zetten, met keuze factureerbaar).
- Na het opslaan wordt de werkbon als PDF gedownload, met logo, klantgegevens, werkzaamheden, materialen en handtekening. Later kun je de PDF opnieuw downloaden.
- Een ondertekende werkbon is niet meer te wijzigen; alleen een beheerder kan hem verwijderen. Werkbonnen staan in de activiteit van het ticket en gaan mee in de back-up.
- SQL: `supabase/31-werkbonnen.sql`.

## 1.35.0 – 24 december 2026

Klantgezondheid.

- Per actieve klant een signaal: Goed, Aandacht of Risico, met de redenen erbij.
- Signalen: veel meer tickets dan normaal (30 dagen tegenover de 90 dagen ervoor), open kritieke tickets, tickets over de SLA, ontevreden beoordelingen (90 dagen), geen actief contract of een contract dat binnen 30 dagen afloopt, strippenkaart negatief of bijna op, en licenties, domeinen, SSL of garantie die verlopen (zijn).
- Op het dashboard: "Klanten die aandacht nodig hebben", risico bovenaan.
- In de klantenlijst een stip bij klanten met aandacht of risico; op de klantpagina alle redenen.
- Labels: toevoegen terwijl een vorig label nog wordt opgeslagen gaat niet meer verloren.
- Werkdruktabel op het dashboard compacter.

## 1.34.0 – 24 december 2026

Kennisbank-suggesties bij een nieuw ticket.

- Tijdens het typen van de titel en omschrijving van een nieuw ticket stelt de app artikelen uit de kennisbank voor die erop lijken (op titel, tags, tekst en categorie).
- Een artikel opent in een nieuw tabblad, zodat je half ingevulde ticket blijft staan.
- Nieuwe snelkoppeling `#artikel-<nummer>` opent een kennisbankartikel direct.

## 1.33.0 – 24 december 2026

Labels op tickets.

- Vrije labels op een ticket, zoals "wacht op levering" of "herhaalprobleem" (max. 10 per ticket, 30 tekens per label).
- Toevoegen en weghalen in het ticket; bestaande labels worden voorgesteld en houden hun schrijfwijze.
- Labels staan als kleine labels in de ticketlijst, je kunt erop filteren (ook in opgeslagen weergaven) en de zoekbalk vindt ze.
- Toevoegen en weghalen staat in de activiteit van het ticket.
- SQL: `supabase/30-labels.sql`.

## 1.32.0 – 23 december 2026

Auditlog.

- Nieuwe pagina "Auditlog" (onder Beheer), zichtbaar voor iedereen van ICT.
- Legt vast wie wanneer iets heeft aangemaakt, gewijzigd of verwijderd in klanten, contactpersonen, contracten, strippenkaarten, licenties, domeinen, IT-documentatie, categorieën, gebruikers, vrije dagen, sjablonen, terugkerende taken en projectsjablonen.
- Per wijziging zie je welke velden zijn veranderd, met de oude en de nieuwe waarde.
- Filteren op onderdeel, collega en klant; oudere regels laad je met "Meer laden".
- Tickets staan niet in het auditlog: die hebben hun eigen activiteit in het ticket.
- SQL: `supabase/29-auditlog.sql`.

## 1.31.0 – 23 december 2026

Werkdruk en afwezigheid.

- Nieuwe pagina "Werkdruk" (onder Overzicht): per collega de open, kritieke en verlopen (SLA) tickets, geboekte uren per dag deze week, het weektotaal en vorige week.
- Afwezigheid (vakantie, ziek, vrij, cursus, anders) vult iedereen zelf in; een beheerder kan het ook voor een ander doen. Afwezige dagen zijn lichtblauw in het overzicht.
- Compacte werkdruktabel op het dashboard, met hoeveel open tickets aan niemand zijn toegewezen.
- In de agenda staat per dag wie er afwezig is.
- SQL: `supabase/28-afwezigheid.sql`.

## 1.30.0 – 23 december 2026

Facturatie.

- Nieuwe pagina "Facturatie" (onder Overzicht): alle factureerbare uren van een maand per klant, met afrekenwijze, open uren en open bedrag. Standaard staat de vorige maand open.
- Het tarief komt uit het contract dat op die dag gold; strippenkaart-uren hebben geen bedrag.
- CSV voor het boekhoudpakket: alle open regels van de maand in één bestand, of per klant een eigen bestand (puntkomma, decimale komma).
- Beheerders markeren de uren van een klant als gefactureerd, met een optioneel factuurnummer. Terugzetten kan ook.
- Gefactureerde uren staan op slot: ze kunnen niet meer worden gewijzigd of verwijderd, zodat er niets dubbel of anders op een factuur komt.
- SQL: `supabase/27-facturatie.sql`.

## 1.29.0 – 23 december 2026

Projecten.

- Nieuwe pagina "Projecten" (onder Werk) voor grotere klussen, zoals een migratie of verhuizing.
- Een project heeft een klant (of is intern), projectleider, status (Gepland, Actief, On hold, Afgerond), startdatum, deadline en urenbudget.
- Deeltaken zijn gewone tickets: SLA, uren, timer, checklist en toewijzing werken zoals altijd.
- Fasen met eigen deadline; een fase is afgerond als alle tickets erin klaar zijn of als je hem afvinkt.
- Voortgangsbalk (taken klaar) en budgetbalk (geboekte uren). Vanaf 80% wordt het oranje, boven het budget rood met een melding.
- Projectsjablonen met fasen en taken; een nieuw project uit een sjabloon maakt alle tickets meteen aan. Twee voorbeelden staan klaar: "Nieuwe werkplek" en "Kantoorverhuizing".
- In een ticket kies je het project en de fase; de ticketlijst toont de projectnaam.
- SQL: `supabase/26-projecten.sql`.

## 1.28.0 – 23 december 2026

IT-documentatie per klant.

- Nieuw blok "IT-documentatie" op de klantpagina met vier tabbladen:
  - Netwerk & omgeving: internetprovider, verbinding, IP-reeks, gateway, router, wifi-netwerk, domein, DNS, mailomgeving, back-up, beheer op afstand en notities.
  - Pagina's: vrije pagina's per klant, zoals een back-upprocedure of netwerkschema.
  - Leveranciers: naam, wat ze leveren, contactpersoon, telefoon, e-mail, klantnummer en portaal.
  - Wachtwoorden: alleen verwijzingen (kluis, map en link). Tekst die op een wachtwoord lijkt ("ww: …", "password=…") wordt geweigerd.
- Bij een ticket met een klant staat de documentatie van die klant direct in het ticket, met een knop naar de klantpagina.
- Nieuwe tabellen worden meegenomen in de dagelijkse back-up.
- SQL: `supabase/25-documentatie.sql`.

## 1.27.0 – 23 december 2026

Nieuwe, zakelijke vormgeving.

- Lettertype IBM Plex Sans, basis 14px, cijfers in vaste breedte.
- Iconen (lucide) in plaats van emoji, overal in de app.
- Tickets als compacte tabel met rijen; tickets die aan jou zijn toegewezen hebben een limoen streep.
- Witte bovenbalk met zoeken (Ctrl K), meldingen, thema en account.
- Zijbalk in groepen (Werk, Klanten, Overzicht, Beheer) met iconen en een limoen markering voor de actieve pagina.
- Kleuren: navy als hoofdkleur, limoen alleen als signaal; panelen met een dunne rand in plaats van schaduw.
- Dashboard: status als compacte strook.
- Nieuw ticket heeft een eigen pagina; na aanmaken ga je naar de ticketlijst.
- Donkere modus en compacte weergave aangepast aan het nieuwe ontwerp.

## 1.26.0 – 23 december 2026

- "Ingelogd blijven op dit apparaat" bij het inloggen (standaard aan): je blijft ingelogd, ook na het sluiten van de browser of de app
- Uitgezet: je sessie geldt alleen voor dat tabblad en verdwijnt als de browser dicht gaat
- Verlopen sessie: de app ververst hem eerst zelf en probeert het opnieuw, in plaats van je meteen uit te loggen
- Geen nieuwe SQL nodig

## 1.25.0 – 23 december 2026

- Installeren als app: in Chrome/Edge via het installatie-icoon in de adresbalk, op Android via "Toevoegen aan startscherm", op iPhone via Delen → "Zet op beginscherm"; met eigen ICTmyday-icoon en snelkoppelingen "Nieuw ticket" en "Mijn tickets"
- Zonder internet een nette melding in plaats van een lege pagina (tickets worden niet offline bewaard)
- Telefoon: inklapbaar menu, compacte kop, zoekknop als icoon, grotere knoppen en vinkjes, ticketpaneel over het hele scherm
- Paginatitel "ICTmyday Tickets" en eigen favicon
- Geen nieuwe SQL nodig

## 1.24.0 – 23 december 2026

- Tickets samenvoegen: in een ticket "Dit ticket is dubbel? Samenvoegen met een ander ticket"; tickets van dezelfde klant staan bovenaan
- Notities, uren, bijlagen, checklist (achteraan), apparaten, bezoeken, koppelingen en een lopende timer gaan mee naar het ticket dat blijft
- Het dubbele ticket wordt Gesloten, krijgt een interne notitie "Samengevoegd in #..." en staat als "dubbel van #..."; beide tijdlijnen tonen het samenvoegen
- Geen nieuwe SQL nodig

## 1.23.0 – 23 december 2026

- @collega noemen in een notitie: typ @ en kies uit de suggesties (Tab of Enter); genoemde namen staan vet, jouw eigen naam gemarkeerd
- Belletje in de kop met meldingen: als iemand je @noemt of een ticket aan je toewijst; klik opent het ticket, "Alles gelezen"
- Desktopmeldingen (Instellingen): Windows-melding bij een nieuwe melding zolang het ticketsysteem in een tabblad open staat
- supabase/24-inbox.sql (nog uitvoeren in Supabase)

## 1.22.0 – 23 december 2026

- Timer in elk ticket: ▶ starten, ■ stoppen en boeken (met omschrijving en factureerbaar); minimaal 1 minuut, maximaal 24 uur
- Eén timer per persoon, ook na sluiten van de browser; starten op een ander ticket stopt en boekt de vorige; op de ticketkaart staat "⏱ timer loopt"
- Screenshot plakken (Ctrl+V) in het notitieveld voegt hem toe als bijlage (screenshot-datum-tijd.png)
- Concept: een halve notitie blijft bewaard als je het ticket sluit of de pagina herlaadt (per ticket, in deze browser)
- supabase/23-timer.sql (nog uitvoeren in Supabase)

## 1.21.0 – 23 december 2026

- Opgeslagen weergaven boven de ticketlijst: status, zoekterm, filters, sortering en lijst/bord in één klik
- "+ Huidige filters opslaan": persoonlijk, of (beheerder) gedeeld met het team (👥)
- Eigen weergaven verwijder je zelf; gedeelde alleen een beheerder
- Back-up bevat ook opgeslagen weergaven
- supabase/22-weergaven.sql (nog uitvoeren in Supabase)

## 1.20.0 – 23 december 2026

- Nieuwe pagina "Bord": kolommen per status, kaartjes met prioriteitskleur, klant en SLA
- Slepen naar een andere kolom wijzigt de status (met ongedaan maken); zonder muis via de keuzelijst op het kaartje
- "Rijen per collega": slepen naar een andere rij wijst het ticket ook toe
- Opgelost en Gesloten tonen standaard alleen de laatste 7 dagen
- Op Alle tickets en Mijn tickets: wisselknop Lijst/Bord (wordt onthouden); filters en zoeken werken ook op het bord
- De melding "Ongedaan maken" staat nu rechtsonder
- Geen nieuwe SQL nodig

## 1.19.0 – 23 december 2026

- "Pak op"-knop op elke ticketkaart: aan jou toewijzen en (als hij Open is) In behandeling zetten, in één klik
- Ongedaan maken: na een statuswijziging, toewijzing, bulkactie of verwijderen staat er 10 seconden een knop "Ongedaan maken"
- Verwijderen gebeurt pas na die 10 seconden; sluit je het venster eerder, dan wordt het meteen uitgevoerd
- Vastpinnen met ☆ op een ticket; vastgepinde en recent bekeken tickets/klanten staan bovenaan het dashboard (per persoon, per browser)
- Geen nieuwe SQL nodig

## 1.18.0 – 23 december 2026

- Donkere modus: kies in Instellingen → Weergave tussen "Zoals Windows/telefoon", Licht en Donker; met de maan/zon-knop in de kop wissel je snel
- Bij "Zoals Windows/telefoon" wisselt het mee zodra je apparaat wisselt; geen witte flits bij het laden
- Compacte weergave: kleinere ticketkaarten zonder omschrijving
- Lettergrootte: klein, normaal of groot (alles schaalt mee)
- Instellingen gelden per browser
- Geen nieuwe SQL nodig

## 1.17.0 – 22 december 2026

- Microsoft Teams via een Workflows-webhook (TEAMS_WEBHOOK_URL, zelf instellen in Vercel)
- Bericht bij een nieuw kritiek ticket of als de prioriteit naar Kritiek gaat
- SLA-berichten: binnen een uur verlopen en verlopen, één keer per deadline; gecontroleerd als het systeem open staat (hooguit eens per 5 minuten) en in de ochtendtaak
- Bericht als een strippenkaart onder nul gaat
- Elke werkdag een ochtendsamenvatting: open, te laat, deadline vandaag, niet toegewezen, per collega (incl. bezoeken van vandaag) en wat binnenkort verloopt (op 30/14/7/3/1/0 dagen)
- Instellingen → Microsoft Teams (beheerders): status, testbericht, samenvatting nu sturen
- Een mislukt Teams-bericht laat de actie zelf nooit mislukken; fouten staan in het logboek
- supabase/21-teams.sql (nog uitvoeren in Supabase)

## 1.16.0 – 22 december 2026

- Nieuwe pagina Agenda: weekweergave van klantbezoeken (mijn agenda, een collega of iedereen), bezoek plannen, verplaatsen en verwijderen
- Bezoek hoort bij een ticket; locatie wordt ingevuld met het adres van de klant; waarschuwing als de collega dan al een bezoek heeft
- In elk ticket: blok "Bezoeken"; plannen, verplaatsen en verwijderen staan in de tijdlijn
- Persoonlijke iCal-link voor Outlook (Abonneren vanaf internet); alleen een hash van de link wordt bewaard, nieuwe link maken of uitzetten kan altijd
- Zijbalk scrollt nu als er meer menu-items zijn dan op het scherm passen
- supabase/20-agenda.sql (nog uitvoeren in Supabase)

## 1.15.0 – 22 december 2026

- Overal zoeken met Ctrl+K, / of de knop "Zoeken" in de kop: tickets (ook op #nummer), klanten (ook op contactpersoon en telefoon), apparaten (merk, asset tag, serienummer), kennisbank en pagina's; pijltjes + Enter
- Sneltoetsen: N = nieuw ticket, G dan D/T/M/K = dashboard/tickets/mijn tickets/klanten, J/K = volgende/vorige ticket, R = reageren, Esc = sluiten, ? = overzicht
- Sneltoetsen werken niet tijdens het typen in een veld
- Geen nieuwe SQL nodig

## 1.14.0 – 22 december 2026

- Ticketsjablonen (Instellingen → Sjablonen): titel, omschrijving, prioriteit, categorie en een checklist; kies een sjabloon bij "Nieuw ticket"
- Vaste teksten: met één klik in een notitie of klantcontact zetten
- Checklist in elk ticket: stappen toevoegen, afvinken (direct zichtbaar), verwijderen; voortgang op de ticketkaart (☑ 2/5); afvinken staat in de tijdlijn
- Back-up bevat ook sjablonen en checklists
- supabase/19-sjablonen-checklists.sql (nog uitvoeren in Supabase)

## 1.13.0 – 22 december 2026

- Licenties & abonnementen per klant: product, leverancier, aantal, verloopdatum, automatisch verlengen
- Domeinen per klant: registrar, DNS, verloopdatum van de registratie
- SSL-certificaten: het systeem leest het certificaat van elke website zelf (bij toevoegen, met "SSL nu controleren" en dagelijks in de ochtendtaak) en toont verlopen/ongeldige certificaten en fouten
- Pagina "Verloopt binnenkort": licenties, domeinen, SSL en garantie van apparaten die binnen 30 dagen (instelbaar) verlopen of al verlopen zijn; melding op het dashboard
- Back-up bevat ook contracten, strippenkaarten, licenties en domeinen
- supabase/18-verloopdata.sql (nog uitvoeren in Supabase)

## 1.12.0 – 22 december 2026

- Maandoverzicht per klant als PDF met het ICTmyday-logo, te maken op de klantpagina en op de pagina Uren
- Per urenregel: datum, ticket, collega, omschrijving, tijd en bedrag (tarief van het contract dat op die dag gold); niet-factureerbare uren grijs
- Totalen (geboekt, factureerbaar, niet factureerbaar, bedrag excl. btw) en strippenkaart (begin- en eindsaldo, bijgekocht, verbruikt)
- Geen nieuwe SQL nodig

## 1.11.0 – 22 december 2026

- Strippenkaart per klant: beheerders kopen uren bij (aantal, datum, prijs, notitie) en kunnen een bundel verwijderen
- Saldo = gekochte uren min factureerbare uren op tickets van de klant vanaf de eerste bundel; mag negatief worden (tekort)
- Saldo zichtbaar in de klantenlijst, op de klantpagina en in het ticket; ververst na het boeken van tijd
- Klantenlijst ververst nu ook automatisch
- supabase/17-strippenkaart.sql (nog uitvoeren in Supabase)

## 1.10.0 – 22 december 2026

- Contracten per klant (alleen beheerders beheren, iedereen ziet ze): naam, type (Beheercontract, Strippenkaart, Nacalculatie, Overig), looptijd, uurtarief
- Eigen reactie- en oplostijden per prioriteit; leeg = standaard
- Eigen werktijden per contract: kantoortijden, 24/7 of aangepast (tijden, dagen, feestdagen wel/niet vrij)
- Tickets krijgen het contract dat geldt op de aanmaakdatum; bij wijzigen van een contract worden open tickets van die klant herberekend
- Reactietijd: eerste opmerking of eerste statuswijziging vanaf Open telt als reactie; label "Reactie te laat" op de kaart, "op tijd/te laat" in het ticket
- supabase/16-contracten.sql (nog uitvoeren in Supabase); zonder dit bestand werkt alles zoals eerst

## 1.9.0 – 21 december 2026

- Dagelijkse back-up van alle tabellen als JSON naar een aparte privé GitHub-repository (backups/JJJJ/MM/ticketsysteem-JJJJ-MM-DD.json), in dezelfde dagelijkse taak als terugkerende taken
- Weigert te schrijven naar een openbare repository; token komt nooit in het logboek
- Beheerders: knop "Volledige export downloaden" en status van de back-up onder Instellingen
- Nieuwe omgevingsvariabelen BACKUP_GITHUB_REPO en BACKUP_GITHUB_TOKEN (zelf instellen in Vercel)
- Bijlagebestanden zelf zitten niet in de back-up (alleen hun gegevens)

## 1.8.0 – 21 december 2026

- Terugkerende taken: elke werkdag, wekelijks, maandelijks of jaarlijks een ticket (met klant, prioriteit, categorie en toewijzing)
- Werkdagen slaan weekenden, feestdagen en vrije dagen over; de 31e wordt in kortere maanden de laatste dag
- Dagelijkse taak via Vercel Cron (rond 5:00 UTC); gemiste dagen leveren één ticket op, geen stapel
- "Nu uitvoeren" per taak en voor de hele dagelijkse taak; logboek onder Instellingen (beheerders)
- Nieuwe omgevingsvariabele CRON_SECRET (zelf instellen in Vercel)
- supabase/15-terugkerend.sql (nog uitvoeren in Supabase)

## 1.7.0 – 21 december 2026

- Nieuwe pagina Kennisbank (alleen ICT): artikelen met categorie, trefwoorden en eenvoudige opmaak (koppen, stappen, code, links)
- Zoeken in titel, trefwoorden en tekst; filter op categorie; voorbeeldweergave tijdens schrijven
- Bij open tickets verschijnen passende artikelen als suggestie, met doorklik
- Verwijderen alleen door de auteur of een beheerder
- supabase/14-kennisbank.sql (nog uitvoeren in Supabase)

## 1.6.0 – 21 december 2026

- Nieuwe pagina Inventaris: apparaten per klant met type, merk/model, serie- en assetnummer, gebruiker, locatie, aanschaf, garantie en status
- Waarschuwing als de garantie verlopen is of binnen 60 dagen afloopt, met filter
- Apparaten koppelen aan tickets (alleen van dezelfde klant); tickethistorie per apparaat
- Klantpagina toont het aantal apparaten met doorklik naar de inventaris van die klant
- supabase/13-inventaris.sql (nog uitvoeren in Supabase)

## 1.5.0 – 21 december 2026

- Tickets koppelen: "gerelateerd" (beide kanten zichtbaar) of "dit ticket is een dubbel van"
- Bij een dubbel kan het ticket direct gesloten worden; de kaart toont "dubbel van #nummer" met doorklik
- Koppelen en ontkoppelen staat bij beide tickets in het activiteitenlog
- supabase/12-koppelingen.sql (nog uitvoeren in Supabase)

## 1.4.0 – 21 december 2026

- Tijdregistratie per ticket: urenregels met datum, duur (bijv. 1:30, 1,5u, 90), omschrijving en factureerbaar/intern
- Bestede tijd zichtbaar op de ticketkaart en in het detailvenster
- Nieuwe pagina Uren: totalen per klant, medewerker en categorie per periode, met CSV-export voor facturatie
- Eigen urenregels wijzigen/verwijderen; beheerders kunnen alle regels aanpassen
- De ticketlijst blijft werken als de urentabel nog niet is aangemaakt
- supabase/11-tijdregistratie.sql (nog uitvoeren in Supabase)

## 1.3.0 – 21 december 2026

- Klanttevredenheid vastleggen op afgehandelde tickets: duim omhoog/omlaag + opmerking van de klant
- Bij "niet tevreden" kan het ticket direct heropend worden
- Duim zichtbaar op de ticketkaart; vastleggen en wijzigen staat in het activiteitenlog
- Statistieken: percentage tevreden en tevredenheid per klant (laagste eerst)
- supabase/10-tevredenheid.sql

## 1.2.0 – 21 december 2026

- Deadlines slaan Nederlandse feestdagen over (Pasen, Hemelvaart en Pinksteren automatisch; Bevrijdingsdag in lustrumjaren)
- Beheerders kunnen extra vrije dagen toevoegen (bijv. brugdagen); open deadlines worden direct herberekend
- Tijdens "Wacht op klant" staat de SLA-klok stil; daarna schuift de deadline op met de gewachte werktijd
- Label "SLA gepauzeerd" op tickets die op de klant wachten
- Vercel bouwt alleen nog main (geen deploys per werkbranch)
- supabase/09-sla-pauze-feestdagen.sql

## 1.1.0 – 21 december 2026

- Klanten en contactpersonen (pagina Klanten): zoeken, archiveren, tickets per klant
- Elk ticket gaat over een klant (met optionele contactpersoon); bellen/mailen met één klik
- Filteren en zoeken op klant, klant in de CSV-export, statistiek "openstaand per klant"
- Soort opmerking: notitie, gebeld, gemaild of bezoek bij klant (contacthistorie)
- Rol "medewerker" (meldportaal) verwijderd: het systeem is alleen voor ICT
- supabase/08-klanten.sql

## 1.0.0 – 21 december 2026

Eerste gemarkeerde versie van het ICTmyday-ticketsysteem (testomgeving).

- Tickets aanmaken, bewerken, statussen, prioriteiten, zoeken en filteren
- Inloggen met e-mail/wachtwoord (Supabase Auth), rollen beheerder en ICT-medewerker, uitnodigen per e-mail
- Opmerkingen, interne notities en activiteitenlog per ticket
- Categorieën en deadlines (SLA) in werktijd ma-vr 8:30-17:00
- Mijn tickets, filters, sorteren, bulkacties en CSV-export
- Statistieken met grafieken
- Bijlagen in privé-opslag (max. 10 MB)
- Live verversen via Supabase Realtime
- E-mailmeldingen (Resend of SMTP; uit tot ingesteld)
- Automatische tests in GitHub Actions

Omgevingen: Vercel + Supabase (https://test-ticketsysteem-frontend.vercel.app) en CT 101
(Express + SQLite achter Nginx Basic Auth).
