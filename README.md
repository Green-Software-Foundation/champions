# GSF Champions

Directory site for [Green Software Champions](https://wiki.greensoftware.foundation/champion): speakers, writers, organizers, mentors, and contributors working on greener software.

**Source of truth:** Notion Champions DBs (not GitHub YAML). Approvals happen by setting **Status** in Notion. See [docs/notion-ops.md](docs/notion-ops.md).

## Apply

- Public apply: [https://grnsft.org/champions/apply](https://grnsft.org/champions/apply) (Notion form)
- Program overview: [wiki](https://wiki.greensoftware.foundation/champion)

Applications are open again via the Notion form. GSF reviews rows in Notion (`Pending` → `Approved` / `Rejected` / `Hidden`). No GitHub PR is required to approve a champion.

## Profile & activity updates

Edit the champion (and related activities) in Notion. Do not add YAML/JSON profile files to this repository.

- Champions DBs hub: [Notion](https://app.notion.com/p/grnsft/Champions-DBs-3128a5702d8e4fccaae818ca5969cc6a)

## Local development

```bash
npm install
cp .env.example .env   # optional; without NOTION_API_KEY, data seeds from archive YAML
npm run fetch-notion   # writes src/data/champions.json
npm run dev            # http://localhost:4321
```

### Useful scripts

| Script | Purpose |
|--------|---------|
| `npm run fetch-notion` | Pull Approved champions from Notion (or seed from `archive/champions-yaml` if no API key) |
| `npm run build:full` | Fetch → Astro build → Algolia sync (Netlify production command) |
| `npm run compare-csv -- path/to/export.csv` | Diff Notion CSV vs archived YAML ([reports/README.md](reports/README.md)) |
| `npm run algolia` | Reindex Algolia from `src/data/champions.json` |

## Deploy

Production targets **Netlify** (`netlify.toml`). Cutover checklist: [docs/netlify-migration.md](docs/netlify-migration.md).

GitHub Pages workflow is disabled after cutover.
