/**
 * One-time / offline bootstrap: convert legacy YAML profiles into src/data/champions.json.
 * Used when NOTION_API_KEY is unset so local builds still work during cutover.
 *
 * Usage: node scripts/seed-champions-from-yaml.cjs
 */

const fs = require("fs");
const path = require("path");
const yaml = require("js-yaml");

const ROOT = path.resolve(__dirname, "..");
const YAML_DIR = path.join(ROOT, "archive", "champions-yaml");
const OUT_DIR = path.join(ROOT, "src", "data");
const OUT_FILE = path.join(OUT_DIR, "champions.json");

function slugifyName(firstName, lastName) {
  return `${firstName || ""}-${lastName || ""}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function toIsoDate(value) {
  if (!value) return undefined;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function mapChampion(filename, data) {
  const id = filename.replace(/\.yaml$/, "");
  const github = data?.social?.github;
  const activities = (data?.activities || []).map((a) => ({
    contributionType: a.contributionType,
    linkedGSFProject: a.linkedGSFProject,
    subtype: a.subtype,
    dateFrom: toIsoDate(a.dateFrom),
    dateTo: toIsoDate(a.dateTo),
    title: a.title,
    subtitle: a.subtitle,
    description: a.description,
    url: a.url,
    relatedEvent: a.relatedEvent,
  }));

  return {
    id,
    firstName: data.firstName,
    lastName: data.lastName,
    role: data.role,
    organization: data.organization,
    languages: data.languages || [],
    pronoun: data.pronoun,
    country: data.country,
    city: data.city,
    bio: data.bio,
    type: data.type === "expert" ? "expert" : "normal",
    social: {
      github: data.social?.github,
      linkedin: data.social?.linkedin,
      twitter: data.social?.twitter,
      website: data.social?.website,
    },
    activities,
    // notes intentionally omitted (private)
    source: "yaml-seed",
  };
}

function main() {
  if (!fs.existsSync(YAML_DIR)) {
    console.warn("No YAML directory at", YAML_DIR);
    fs.mkdirSync(OUT_DIR, { recursive: true });
    fs.writeFileSync(OUT_FILE, "[]\n");
    return;
  }

  const files = fs.readdirSync(YAML_DIR).filter((f) => f.endsWith(".yaml"));
  const champions = [];

  for (const file of files) {
    try {
      const raw = fs.readFileSync(path.join(YAML_DIR, file), "utf8");
      const data = yaml.load(raw);
      if (!data) continue;
      champions.push(mapChampion(file, data));
    } catch (err) {
      console.error("Failed to parse", file, err.message);
    }
  }

  champions.sort((a, b) =>
    `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`)
  );

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(champions, null, 2) + "\n");
  console.log(`Wrote ${champions.length} champions to ${OUT_FILE}`);
}

main();
