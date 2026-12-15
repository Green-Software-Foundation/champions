/**
 * Fetch publishable Champion profiles (+ activities) from Notion
 * and write src/data/champions.json for the Astro site + Algolia sync.
 *
 * Live GSF schema (Champion Profiles / Activities DBs):
 * - Publish gate: Champ Status = Normal
 *   (also legacy: empty Champ Status + GSF Status approved-like)
 * - Hidden: Champ Status = Inactive
 * - Join activities by GitHub handle (title fields)
 * - Private fields (email, notes, …) are never written
 *
 * Usage: node scripts/fetch-notion-data.cjs
 * Env: NOTION_API_KEY, NOTION_PROFILES_DATABASE_ID, NOTION_ACTIVITIES_DATABASE_ID
 */

try {
  require("dotenv").config();
} catch (_) {
  /* optional locally; Netlify injects env */
}

const { Client } = require("@notionhq/client");
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const DATA_DIR = path.join(ROOT, "src", "data");
const OUT_FILE = path.join(DATA_DIR, "champions.json");

const NOTION_API_KEY = process.env.NOTION_API_KEY;
const PROFILES_DB =
  process.env.NOTION_PROFILES_DATABASE_ID ||
  "89d99dea-5af5-45b1-8169-e95c70745d2f";
const ACTIVITIES_DB =
  process.env.NOTION_ACTIVITIES_DATABASE_ID ||
  "0c0e7c85-d82a-4a63-abfd-4e12b7c32cdf";

/** Champ Status values that must never appear on the site */
const HIDDEN_CHAMP_STATUSES = new Set(["inactive", "hidden", "rejected"]);

/** Champ Status values that explicitly publish */
const PUBLISH_CHAMP_STATUSES = new Set(["normal", "approved", "expert"]);

/** Legacy GSF Status values that mean the old PR was merged / OK */
const LEGACY_APPROVED_GSF = new Set([
  "4 - pr approved + committed",
  "no changes required",
]);

function ensureDataDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function writeChampions(champions) {
  ensureDataDir();
  fs.writeFileSync(OUT_FILE, JSON.stringify(champions, null, 2) + "\n");
  console.log(`Wrote ${champions.length} champions to ${OUT_FILE}`);
}

function seedFromYamlAndExit(reason) {
  console.warn(reason);
  const seed = path.join(__dirname, "seed-champions-from-yaml.cjs");
  const result = spawnSync(process.execPath, [seed], { stdio: "inherit" });
  process.exit(result.status === 0 ? 0 : 1);
}

if (!NOTION_API_KEY) {
  seedFromYamlAndExit(
    "WARNING: NOTION_API_KEY not set — seeding champions.json from legacy YAML."
  );
}

const notion = new Client({
  auth: NOTION_API_KEY,
  notionVersion: "2025-09-03",
});

const dataSourceIdCache = new Map();

async function resolveDataSourceId(databaseId, explicitId, label) {
  if (explicitId) return explicitId;
  if (dataSourceIdCache.has(databaseId)) return dataSourceIdCache.get(databaseId);

  const database = await notion.databases.retrieve({ database_id: databaseId });
  const dataSources = database.data_sources ?? database.dataSources ?? [];

  if (!dataSources.length) {
    throw new Error(`No data sources found for ${label} (${databaseId}).`);
  }

  if (dataSources.length > 1) {
    console.warn(
      `[notion] ${label} has multiple data sources; using ${
        dataSources[0].name || dataSources[0].id
      }. Set NOTION_*_DATA_SOURCE_ID to override.`
    );
  }

  const id = dataSources[0].id;
  dataSourceIdCache.set(databaseId, id);
  return id;
}

async function fetchAllFromDataSource(dataSourceId, filter) {
  const results = [];
  let cursor;
  do {
    const response = await notion.dataSources.query({
      data_source_id: dataSourceId,
      start_cursor: cursor,
      ...(filter ? { filter } : {}),
    });
    for (const page of response.results) {
      if (page && page.properties) results.push(page);
    }
    cursor = response.has_more ? response.next_cursor : undefined;
  } while (cursor);
  return results;
}

/** Strip BOM / odd prefixes Notion sometimes puts on title props */
function cleanKey(name) {
  return String(name || "").replace(/^\uFEFF/, "").trim();
}

function getProp(properties, names) {
  const wanted = names.map(cleanKey);
  for (const name of wanted) {
    if (properties[name] !== undefined) return properties[name];
  }
  for (const key of Object.keys(properties)) {
    const cleaned = cleanKey(key);
    if (wanted.some((w) => w.toLowerCase() === cleaned.toLowerCase())) {
      return properties[key];
    }
  }
  return undefined;
}

function richText(arr) {
  if (!arr || !Array.isArray(arr)) return "";
  return arr.map((t) => t.plain_text || "").join("").trim();
}

function propPlain(prop) {
  if (!prop) return "";
  switch (prop.type) {
    case "title":
      return richText(prop.title);
    case "rich_text":
      return richText(prop.rich_text);
    case "select":
      return prop.select?.name || "";
    case "status":
      return prop.status?.name || "";
    case "multi_select":
      return (prop.multi_select || []).map((s) => s.name);
    case "url":
      return prop.url || "";
    case "email":
    case "phone_number":
      return ""; // never export
    case "date":
      return prop.date?.start || "";
    case "checkbox":
      return !!prop.checkbox;
    case "number":
      return prop.number;
    case "files": {
      const f = prop.files?.[0];
      return f?.file?.url || f?.external?.url || "";
    }
    default:
      return "";
  }
}

function readString(properties, names) {
  const value = propPlain(getProp(properties, names));
  if (Array.isArray(value)) return value.filter(Boolean).join(", ");
  return value == null ? "" : String(value).trim();
}

function readStringList(properties, names) {
  const value = propPlain(getProp(properties, names));
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (!value) return [];
  return String(value)
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function slugify(firstName, lastName) {
  return `${firstName || ""}-${lastName || ""}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function normalizeGithub(handle) {
  return String(handle || "")
    .trim()
    .replace(/^@/, "")
    .toLowerCase();
}

function isPublishable(champStatus, gsfStatus) {
  const champ = String(champStatus || "").trim().toLowerCase();
  const gsf = String(gsfStatus || "").trim().toLowerCase();

  if (HIDDEN_CHAMP_STATUSES.has(champ)) return false;
  if (PUBLISH_CHAMP_STATUSES.has(champ)) return true;

  // Legacy rows: Champ Status never backfilled, but old PR workflow approved them
  if (!champ && LEGACY_APPROVED_GSF.has(gsf)) return true;

  return false;
}

function mapActivity(page) {
  const p = page.properties;
  const github = normalizeGithub(
    readString(p, ["Champion GitHub Handle", "GitHub Handle", "GitHub"])
  );
  const contributionTypes = readStringList(p, [
    "Contribution Types",
    "Contribution Type",
  ]);
  const subtype =
    readString(p, [
      "(Editable) Contribution Subtypes",
      "Subtype",
      "Contribution Subtype (from Contribution Subtypes)",
    ]) || "";
  // Notion often leaves Contribution Types empty and only fills subtype
  // (e.g. "Speaking - Meetup Talk") — derive the facet prefix when needed.
  const contributionType =
    contributionTypes[0] ||
    readString(p, ["Subtype"]) ||
    (subtype.includes(" - ") ? subtype.split(" - ")[0].trim() : subtype) ||
    "";
  const url =
    readString(p, ["Activity URL", "YouTube URL", "URL", "Link"]) ||
    propPlain(getProp(p, ["Link to GitHub Issue", "Open in Github (from Linked PR)"])) ||
    undefined;

  return {
    github,
    contributionType,
    linkedGSFProject:
      readString(p, ["GSF Project List", "Project Name", "GSF Projects List"]) ||
      "",
    subtype: subtype || undefined,
    dateFrom: readString(p, ["Activity Start Date", "Start Date"]) || undefined,
    dateTo: readString(p, ["Activity End Date", "End Date"]) || undefined,
    title: readString(p, ["Activity Name", "Title", "Name"]),
    subtitle: readString(p, ["Activity Subtitle", "Subtitle"]) || undefined,
    description: readString(p, ["Activity Description", "Description"]) || undefined,
    url: url || undefined,
    relatedEvent: readString(p, ["Related Event Name", "Related Event"]) || undefined,
  };
}

function mapProfile(page, activitiesByGithub) {
  const p = page.properties;
  const firstName = readString(p, ["First Name"]);
  const lastName = readString(p, ["Last Name"]);
  const github = normalizeGithub(
    readString(p, ["GitHub Handle", "Github Handle", "GitHub"])
  );
  const champStatus = readString(p, ["Champ Status"]);
  const type =
    champStatus.toLowerCase() === "expert" ? "expert" : "normal";

  const activities = (activitiesByGithub.get(github) || [])
    .filter((a) => a.title)
    .map(({ github: _gh, ...rest }) => rest);

  return {
    id: slugify(firstName, lastName) || github,
    notionId: page.id,
    firstName,
    lastName,
    role: readString(p, ["Role"]),
    organization: readString(p, ["Organization"]),
    languages: readStringList(p, ["Languages Spoken", "Languages"]),
    pronoun: readString(p, ["Pronouns", "Pronoun"]) || undefined,
    country: readString(p, ["Country"]),
    city: readString(p, ["City"]) || undefined,
    bio: readString(p, ["Biography", "Bio"]),
    type,
    social: {
      github: github || undefined,
      linkedin:
        readString(p, ["Social Media: LinkedIn", "LinkedIn"]) || undefined,
      twitter:
        readString(p, [
          "Social Media: X/Twitter",
          "Social Media: Other",
          "Twitter",
          "X",
        ]) || undefined,
      website: readString(p, ["Website", "Social Media: Other"]) || undefined,
    },
    activities,
    champStatus: champStatus || undefined,
    source: "notion",
  };
}

async function main() {
  console.log("Fetching Champions from Notion…");

  const profilesDs = await resolveDataSourceId(
    PROFILES_DB,
    process.env.NOTION_PROFILES_DATA_SOURCE_ID,
    "profiles"
  );
  const activitiesDs = await resolveDataSourceId(
    ACTIVITIES_DB,
    process.env.NOTION_ACTIVITIES_DATA_SOURCE_ID,
    "activities"
  );

  const [profilePages, activityPages] = await Promise.all([
    fetchAllFromDataSource(profilesDs),
    fetchAllFromDataSource(activitiesDs),
  ]);

  console.log(`Fetched ${profilePages.length} profile rows`);
  console.log(`Fetched ${activityPages.length} activity rows`);

  const activitiesByGithub = new Map();
  for (const page of activityPages) {
    const activity = mapActivity(page);
    if (!activity.github) continue;
    // Skip archived / on-hold activities when GSF Status says so
    const actGsf = readString(page.properties, ["GSF Status"]).toLowerCase();
    if (actGsf === "archive" || actGsf.startsWith("0 -")) continue;
    if (!activitiesByGithub.has(activity.github)) {
      activitiesByGithub.set(activity.github, []);
    }
    activitiesByGithub.get(activity.github).push(activity);
  }

  const published = [];
  let skippedHidden = 0;
  let skippedOther = 0;

  for (const page of profilePages) {
    const champStatus = readString(page.properties, ["Champ Status"]);
    const gsfStatus = readString(page.properties, ["GSF Status"]);

    if (!isPublishable(champStatus, gsfStatus)) {
      if (HIDDEN_CHAMP_STATUSES.has(champStatus.toLowerCase())) skippedHidden++;
      else skippedOther++;
      continue;
    }

    published.push(mapProfile(page, activitiesByGithub));
  }

  published.sort((a, b) =>
    `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`)
  );

  const withListing = published.filter(
    (c) => c.social?.github && c.activities?.length > 0
  );

  console.log(
    `Publishable profiles: ${published.length} (hidden: ${skippedHidden}, other skipped: ${skippedOther})`
  );
  console.log(
    `With GitHub + ≥1 activity (directory-eligible): ${withListing.length}`
  );

  writeChampions(published);
}

main().catch((err) => {
  console.error("fetch-notion failed:", err);
  process.exit(1);
});
