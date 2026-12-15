/**
 * Compare a Notion CSV export of Champion Profiles against legacy YAML files.
 *
 * Usage:
 *   node scripts/compare-notion-csv.cjs path/to/Champion-Profiles.csv
 *
 * Matching key (first available): GitHub handle, else slug, else firstName-lastName.
 * Private columns (email, phone, notes, …) are ignored.
 * Writes a report to reports/notion-yaml-diff.json
 */

const fs = require("fs");
const path = require("path");
const yaml = require("js-yaml");

const ROOT = path.resolve(__dirname, "..");
const YAML_DIR = path.join(ROOT, "archive", "champions-yaml");
const REPORT_DIR = path.join(ROOT, "reports");

const PRIVATE_HEADERS = [
  "email",
  "e-mail",
  "phone",
  "mobile",
  "notes",
  "internal",
  "reviewer",
  "private",
];

const PUBLIC_FIELDS = [
  "firstName",
  "lastName",
  "role",
  "organization",
  "country",
  "city",
  "bio",
  "type",
  "github",
  "linkedin",
  "twitter",
  "website",
];

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      continue;
    }
    if (ch === ",") {
      row.push(cell);
      cell = "";
      continue;
    }
    if (ch === "\n" || (ch === "\r" && next === "\n")) {
      if (ch === "\r") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      continue;
    }
    if (ch === "\r") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      continue;
    }
    cell += ch;
  }
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function normalizeHeader(h) {
  return String(h || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function headerToField(header) {
  const h = normalizeHeader(header);
  const map = {
    "first name": "firstName",
    firstname: "firstName",
    "last name": "lastName",
    lastname: "lastName",
    surname: "lastName",
    role: "role",
    "job title": "role",
    title: "role",
    organization: "organization",
    organisation: "organization",
    org: "organization",
    country: "country",
    city: "city",
    bio: "bio",
    biography: "bio",
    type: "type",
    "champion type": "type",
    github: "github",
    "github username": "github",
    linkedin: "linkedin",
    twitter: "twitter",
    x: "twitter",
    website: "website",
    url: "website",
    status: "status",
    slug: "slug",
    languages: "languages",
    pronoun: "pronoun",
    pronouns: "pronoun",
  };
  return map[h] || null;
}

function isPrivateHeader(header) {
  const h = normalizeHeader(header);
  return PRIVATE_HEADERS.some((p) => h.includes(p));
}

function norm(value) {
  if (value == null) return "";
  return String(value).trim().replace(/\s+/g, " ");
}

function slugify(firstName, lastName, github) {
  if (github) {
    return norm(github)
      .replace(/^@/, "")
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-");
  }
  return `${firstName || ""}-${lastName || ""}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function matchKey(record) {
  const gh = norm(record.github).replace(/^@/, "").toLowerCase();
  if (gh) return `gh:${gh}`;
  if (record.slug) return `slug:${norm(record.slug).toLowerCase()}`;
  return `name:${slugify(record.firstName, record.lastName)}`;
}

function loadYamlChampions() {
  if (!fs.existsSync(YAML_DIR)) return [];
  const files = fs.readdirSync(YAML_DIR).filter((f) => f.endsWith(".yaml"));
  return files.map((file) => {
    const data = yaml.load(fs.readFileSync(path.join(YAML_DIR, file), "utf8")) || {};
    const id = file.replace(/\.yaml$/, "");
    return {
      id,
      firstName: data.firstName,
      lastName: data.lastName,
      role: data.role,
      organization: data.organization,
      country: data.country,
      city: data.city,
      bio: data.bio,
      type: data.type,
      github: data.social?.github,
      linkedin: data.social?.linkedin,
      twitter: data.social?.twitter,
      website: data.social?.website,
      activityCount: data.activities?.length || 0,
    };
  });
}

function loadCsvChampions(csvPath) {
  const text = fs.readFileSync(csvPath, "utf8");
  const rows = parseCsv(text);
  if (!rows.length) return [];
  const headers = rows[0];
  const fieldIndex = {};
  headers.forEach((h, i) => {
    if (isPrivateHeader(h)) return;
    const field = headerToField(h);
    if (field) fieldIndex[field] = i;
  });

  return rows.slice(1).filter((r) => r.some((c) => norm(c))).map((r) => {
    const get = (f) => (fieldIndex[f] != null ? r[fieldIndex[f]] : "");
    return {
      firstName: get("firstName"),
      lastName: get("lastName"),
      role: get("role"),
      organization: get("organization"),
      country: get("country"),
      city: get("city"),
      bio: get("bio"),
      type: get("type"),
      github: get("github"),
      linkedin: get("linkedin"),
      twitter: get("twitter"),
      website: get("website"),
      status: get("status"),
      slug: get("slug"),
    };
  });
}

function main() {
  const csvPath = process.argv[2];
  if (!csvPath) {
    console.error(
      "Usage: node scripts/compare-notion-csv.cjs path/to/Champion-Profiles.csv"
    );
    process.exit(1);
  }
  if (!fs.existsSync(csvPath)) {
    console.error("CSV not found:", csvPath);
    process.exit(1);
  }

  const yamlChampions = loadYamlChampions();
  const csvChampions = loadCsvChampions(csvPath);

  const yamlByKey = new Map();
  for (const c of yamlChampions) {
    yamlByKey.set(matchKey(c), c);
  }
  const csvByKey = new Map();
  for (const c of csvChampions) {
    csvByKey.set(matchKey(c), c);
  }

  const onlyInYaml = [];
  const onlyInNotion = [];
  const fieldDiffs = [];

  for (const [key, y] of yamlByKey) {
    if (!csvByKey.has(key)) {
      onlyInYaml.push({ key, id: y.id, name: `${y.firstName} ${y.lastName}` });
      continue;
    }
    const n = csvByKey.get(key);
    const diffs = {};
    for (const field of PUBLIC_FIELDS) {
      const a = norm(y[field]).toLowerCase();
      const b = norm(n[field]).toLowerCase();
      if (a !== b) {
        diffs[field] = { yaml: y[field] || "", notion: n[field] || "" };
      }
    }
    if (Object.keys(diffs).length) {
      fieldDiffs.push({
        key,
        name: `${y.firstName} ${y.lastName}`,
        diffs,
      });
    }
  }

  for (const [key, n] of csvByKey) {
    if (!yamlByKey.has(key)) {
      onlyInNotion.push({
        key,
        name: `${n.firstName} ${n.lastName}`,
        status: n.status,
      });
    }
  }

  const report = {
    generatedAt: new Date().toISOString(),
    csvPath,
    counts: {
      yaml: yamlChampions.length,
      notionCsv: csvChampions.length,
      onlyInYaml: onlyInYaml.length,
      onlyInNotion: onlyInNotion.length,
      fieldDiffRows: fieldDiffs.length,
    },
    onlyInYaml,
    onlyInNotion,
    fieldDiffs,
    notes: [
      "Private columns (email, phone, notes, …) are ignored.",
      "Notion is source of truth — resolve real drifts in Notion, not by editing YAML.",
      "Activity counts are not compared unless you also export the Activities DB.",
    ],
  };

  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const out = path.join(REPORT_DIR, "notion-yaml-diff.json");
  fs.writeFileSync(out, JSON.stringify(report, null, 2) + "\n");

  console.log(JSON.stringify(report.counts, null, 2));
  console.log(`Report written to ${out}`);
  if (onlyInYaml.length) {
    console.log(`\nOnly in YAML (${onlyInYaml.length}):`);
    onlyInYaml.slice(0, 20).forEach((r) => console.log(" -", r.name, r.key));
  }
  if (onlyInNotion.length) {
    console.log(`\nOnly in Notion CSV (${onlyInNotion.length}):`);
    onlyInNotion.slice(0, 20).forEach((r) =>
      console.log(" -", r.name, r.key, r.status || "")
    );
  }
  if (fieldDiffs.length) {
    console.log(`\nField diffs (${fieldDiffs.length} people):`);
    fieldDiffs.slice(0, 10).forEach((r) =>
      console.log(" -", r.name, Object.keys(r.diffs).join(", "))
    );
  }
}

main();
