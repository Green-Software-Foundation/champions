# Validation reports

## Notion CSV vs YAML

1. In Notion, open **Champion Profiles** → ⋯ → **Export** → CSV.
2. Save the file locally (do not commit CSVs with private fields).
3. Run:

```bash
node scripts/compare-notion-csv.cjs /path/to/Champion-Profiles.csv
```

4. Review `reports/notion-yaml-diff.json`. Fix drifts in **Notion** (source of truth).
5. Private columns (email, phone, notes, …) are ignored by the script.

Until a CSV is provided, run the compare script after export; the tooling is ready.
