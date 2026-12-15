# Netlify migration checklist

This site previously deployed via GitHub Pages ([`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml)). Production should move to Netlify (same pattern as greensoftware.foundation) for deploy previews and Notion-driven rebuilds.

## 1. Create the Netlify site

1. Link the `Green-Software-Foundation/champions` repo in Netlify.
2. Build settings are in [`netlify.toml`](../netlify.toml):
   - Build command: `npm run build:full`
   - Publish directory: `dist`
   - Node: 20
3. Enable deploy previews for pull requests.

## 2. Environment variables (Netlify UI)

| Variable | Purpose |
|----------|---------|
| `NOTION_API_KEY` | Notion integration token (read Champions DBs) |
| `NOTION_PROFILES_DATABASE_ID` | Champion Profiles database UUID |
| `NOTION_ACTIVITIES_DATABASE_ID` | Activities database UUID |
| `NOTION_PROFILES_DATA_SOURCE_ID` | Optional override for Notion data source |
| `NOTION_ACTIVITIES_DATA_SOURCE_ID` | Optional override for Notion data source |
| `ALGOLIA_APP_ID` | Algolia app (must match `PUBLIC_ALGOLIA_APP_ID`) |
| `ALGOLIA_WRITE_API_KEY` | Admin/write key for index sync |
| `PUBLIC_ALGOLIA_APP_ID` | Browser InstantSearch app id (required) |
| `PUBLIC_ALGOLIA_SEARCH_KEY` | Browser search-only API key (required; never use the write key) |

Share the same Notion integration used by directory / greensoftware.foundation where possible; grant it access to the Champions DBs.

## 3. Custom domain cutover

1. In Netlify, add domain `champions.greensoftware.foundation`.
2. Update DNS (CNAME or Netlify nameservers) away from GitHub Pages.
3. Confirm HTTPS and a production deploy that ran `fetch-notion` + Algolia.
4. Disable or delete the GitHub Pages environment / workflow so only Netlify publishes.

## 4. Notion → rebuild without git push

1. In Netlify: Site settings → Build & deploy → Build hooks → add hook (e.g. `notion-status-change`).
2. In Notion: automation on Champion Profiles when Status changes → webhook to that URL (or a small Zapier/Make bridge).
3. Optionally add a daily scheduled deploy as a safety net.

## 5. Verify

- [ ] Production lists Approved champions from Notion
- [ ] Pending / Rejected / Hidden do not appear
- [ ] Email and other private fields are absent from page source and Algolia
- [ ] PR deploy preview builds successfully
- [ ] GitHub Pages no longer serves the domain
