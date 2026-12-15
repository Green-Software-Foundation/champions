import * as dotenv from "dotenv";
dotenv.config();

import fs from "fs";
import path from "path";
import algoliasearch from "algoliasearch";

const appId = (process.env.ALGOLIA_APP_ID || "").trim();
const writeKey = (process.env.ALGOLIA_WRITE_API_KEY || "").trim();

if (!appId || !writeKey) {
  console.warn(
    "ALGOLIA_APP_ID / ALGOLIA_WRITE_API_KEY not set — skipping Algolia sync."
  );
  process.exit(0);
}

const client = algoliasearch(appId, writeKey);

const dataPath = path.join(process.cwd(), "src", "data", "champions.json");

if (!fs.existsSync(dataPath)) {
  console.error("Missing src/data/champions.json — run npm run fetch-notion first");
  process.exit(1);
}

const champions = JSON.parse(fs.readFileSync(dataPath, "utf8"));

const data = champions
  .filter((c) => c?.social?.github && c?.activities?.length > 0)
  .map((c) => ({
    url: c.id,
    objectID: c.id,
    firstName: c.firstName,
    lastName: c.lastName,
    role: c.role,
    organization: c.organization,
    languages: c.languages,
    pronoun: c.pronoun,
    country: c.country,
    city: c.city,
    bio: c.bio,
    type: c.type,
    social: c.social,
    activitiesCount: c.activities?.length || 0,
    // Deduped facet pairs only — full activity lists blow Algolia's record size limit
    activities: (() => {
      const seen = new Set();
      const pairs = [];
      for (const a of c.activities || []) {
        const contributionType = (a.contributionType || "").trim();
        const linkedGSFProject = (a.linkedGSFProject || "").trim();
        if (!contributionType && !linkedGSFProject) continue;
        const key = `${contributionType}\0${linkedGSFProject}`;
        if (seen.has(key)) continue;
        seen.add(key);
        pairs.push({ contributionType, linkedGSFProject });
      }
      return pairs;
    })(),
    image: `https://github.com/${c.social.github}.png`,
  }));

const index = client.initIndex("Champions");

const facetAttributes = [
  "country",
  "type",
  "activities.contributionType",
  "activities.linkedGSFProject",
];

// Match previous directory order (A→Z by name), not activity-count ranking
const customRanking = ["asc(firstName)", "asc(lastName)"];

index
  .setSettings({
    attributesForFaceting: facetAttributes,
    customRanking,
  })
  .then(({ taskID }) => index.waitTask(taskID))
  .then(() => index.replaceAllObjects(data))
  .then(() => {
    console.log(
      `Algolia: imported ${data.length} champions into ${appId}/Champions (facets: ${facetAttributes.join(", ")}; ranking: ${customRanking.join(", ")})`
    );
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
