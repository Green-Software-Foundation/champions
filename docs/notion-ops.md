# Champions Notion process (ops runbook)

Paste or mirror this page under [Champions DBs](https://app.notion.com/p/grnsft/Champions-DBs-3128a5702d8e4fccaae818ca5969cc6a) so GSF can run the program without GitHub.

## Source of truth

- **Champion Profiles** and related **Activities** Notion databases are the source of truth.
- The website reads **Approved** profiles only at build time (Netlify `fetch-notion`).
- Do **not** add or edit YAML/JSON in the GitHub repo to approve champions.

## Application flow

1. Applicant submits via the existing Notion form ([form](https://app.notion.com/p/grnsft/89d99dea5af545b18169e95c70745d2f?v=152456c07cab80029596000c25b157df&source=copy_link)) or the public shortlink `https://grnsft.org/champions/apply`.
2. A new row appears in **Champion Profiles** (and activities in the Activities DB, keyed by GitHub handle).
3. A GSF reviewer checks eligibility (activity in the past year / past 6 months per program rules).
4. Set **Champ Status**:
   - **Normal** — included on the next site build / Algolia sync.
   - **Inactive** — not published; keep the record (soft-remove from the site).
   - empty / other — not published (except legacy rows still marked approved in **GSF Status**).
5. After Champ Status changes, the site updates on the next Netlify deploy (push, deploy preview rebuild, scheduled build, or build hook).

## Champ Status values (publish gate)

| Champ Status | On website? |
|--------------|-------------|
| Normal | Yes (if GitHub handle + ≥1 activity) |
| Inactive | No (soft-remove) |
| empty | Only if legacy **GSF Status** is `4 - PR Approved + Committed` or `No Changes Required` |
| other | No |

Use **Inactive** to remove someone from the site without deleting their Notion row.

## Public vs private fields

### Public (exported to the site + Algolia)

- firstName, lastName, role, organization, languages, pronoun, country, city, bio
- type (`normal` | `expert`)
- social: github, linkedin, twitter, website
- activities (contributionType, linkedGSFProject, subtype, dates, title, subtitle, description, url, relatedEvent)

### Private (never exported)

- email
- phone
- internal notes / reviewer comments
- any other PII or ops-only properties

The fetch script allowlists public fields only. If you add a new Notion property that should appear on the site, update the fetch mapper and this list.

## Editing profiles and activities

- Edit the Notion row (and related activity rows) directly.
- Profile/activity shortlinks that previously wrote files into GitHub are retired; use Notion instead.
- Ensure Approved champions have a **GitHub** username (avatars use `https://github.com/{handle}.png`) and at least one activity.

## Reopen public applications copy

1. Confirm `https://grnsft.org/champions/apply` still points at the Notion form.
2. Update the wiki page [Apply to be a Champion](https://wiki.greensoftware.foundation/champions-apply): remove “submissions are currently paused” and link the apply form.
3. Site navbar already uses the apply shortlink (“Become a Champion”).

## Rebuild / publish without a code change

1. Prefer a **Netlify build hook** triggered from a Notion automation when Status changes to Approved or Hidden.
2. Or use Netlify **scheduled deploys** (e.g. hourly/daily).
3. Or trigger **Trigger deploy** in the Netlify UI.

## Environment (engineering)

See `.env.example` and [netlify-migration.md](./netlify-migration.md). Required: `NOTION_API_KEY`, profile/activities database IDs, Algolia keys.
