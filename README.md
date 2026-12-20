# THP Finance

Persoonlijke financiën, in dezelfde compacte THP-stijl als **THP Members**.

- Vanilla JS + Vite, PWA (`manifest.webmanifest`)
- Clash Display + Urbanist, strikt monochroom, licht/donker
- Vijf tabs: Overzicht, Transacties, Budget, Doelen, Notes. Vermogen en Trends zitten onder Overzicht; Trends schakelt tussen echte cijfers en prognose
- Vaste lasten, vermogen, maandprognose, vrij besteedbaar bedrag en afschrijfkalender
- Inkomen verdelen over doelen en spaarrekening (potjes), met bewaarde preset in lokale instellingen
- Budgetten met maandlimiet of **zonder maandlimiet** (tracking zonder plafond)
- Transacties per maand, kwartaal, jaar of alles; herhaling ook **per kwartaal**
- Herhalende transacties verschijnen automatisch onder Budget → Vaste lasten
- Doelen zijn een totaaldoel: gespaard, totaal, nog te gaan en voortgang, met categoriekeuze en filter
- Rekeningen, transacties, budget, vaste lasten en doelen zijn aan elkaar gekoppeld
- Lokaal bruikbaar zonder login; optioneel inloggen met hetzelfde THP-account als THP OS / THP Members

## Starten

```bash
npm install
npm run dev
```

Daarna: `npm run build` en `npm run preview`.

Live: [https://truziqscripting.github.io/thp-finance/](https://truziqscripting.github.io/thp-finance/). De productiebuild gebruikt `base: '/thp-finance/'`.

## THP Cloud

`public/config.js` wijst naar het bestaande THP Supabase-project. De publishable key is publiek; rijen zijn afgeschermd met RLS (`auth.uid() = user_id`).

Inloggen: met e-mailadres en wachtwoord van het THP-account. Alleen bestaande THP-accounts. De sessie staat in `localStorage` onder `thpm-auth`, dezelfde sleutel als THP OS en THP Members op `truziqscripting.github.io`. Wie daar al is ingelogd, is in THP Finance ook ingelogd. Uitloggen, inloggen of een token-refresh in een andere tab wordt via `storage`-events overgenomen. Zonder login blijft de app lokaal werken. Na inloggen laadt de app de tabellen `finance_accounts`, `finance_transactions`, `finance_budgets`, `finance_recurring`, `finance_goals`, `finance_notes` en `finance_settings`. Wijzigingen gaan automatisch naar de cloud. Lokale items van vóór het inloggen upload je met **Lokale data uploaden naar cloud**.

Het live schema staat ter documentatie in `supabase/migrations/20261220_thp_finance.sql`. De tabellen bestaan al op het THP-project; voer die SQL niet opnieuw uit tegen productie.

## Data

Bij het eerste bezoek laadt de app voorbeelddata voor december 2026. Via Instellingen kun je thema wisselen, JSON/CSV exporteren (transacties, budgetten en doelen), een back-up importeren, voorbeelddata laden of de app legen. Een budget zonder maandlimiet staat in JSON als `null` en in CSV als `Geen limiet`. Oudere JSON-back-ups met een extra loonadministratie-sleutel worden gewoon geïmporteerd; die sleutel wordt genegeerd.
