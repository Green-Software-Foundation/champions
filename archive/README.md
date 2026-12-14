# Archive

## `champions-yaml/`

Legacy champion profiles that used to live in `src/content/champions/`. They were generated from the Notion DB and are kept only for:

1. Offline seeding when `NOTION_API_KEY` is unset (`npm run seed-yaml` / `npm run fetch-notion` fallback)
2. One-time CSV comparison (`npm run compare-csv`)

Do not add new YAML here. Notion is the source of truth. After Notion fetch is verified in production, this folder can be deleted.
