import fs from "fs";
import path from "path";
import type { Activity, Champion as ChampionType } from "../../types";

export type ChampionRecord = {
  id: string;
  notionId?: string;
  firstName: string;
  lastName: string;
  role: string;
  organization: string;
  languages: string[];
  pronoun?: string;
  country: string;
  city?: string;
  bio: string;
  type: "normal" | "expert" | string;
  social: {
    github?: string;
    linkedin?: string;
    twitter?: string;
    website?: string;
  };
  activities?: Activity[];
  source?: string;
};

function dataPath() {
  return path.join(process.cwd(), "src", "data", "champions.json");
}

/** Load all champions from Notion fetch / YAML seed output. */
export function loadChampions(): ChampionRecord[] {
  const file = dataPath();
  if (!fs.existsSync(file)) {
    console.warn(
      "[champions] src/data/champions.json missing — run npm run fetch-notion"
    );
    return [];
  }
  const raw = fs.readFileSync(file, "utf8");
  const data = JSON.parse(raw) as ChampionRecord[];
  return Array.isArray(data) ? data : [];
}

/** Champions eligible for directory + profile pages. */
export function loadPublishableChampions(): ChampionRecord[] {
  return loadChampions().filter(
    (c) => c.social?.github && c.activities && c.activities.length > 0
  );
}

export function getChampionById(id: string): ChampionRecord | undefined {
  return loadChampions().find((c) => c.id === id);
}

/** Shape used by ProfileCard / InstantSearch hits. */
export function toChampionCard(
  c: ChampionRecord
): ChampionType & { activitiesCount?: number } {
  return {
    firstName: c.firstName,
    lastName: c.lastName,
    role: c.role,
    organization: c.organization,
    languages: c.languages || [],
    pronoun: c.pronoun || "",
    city: c.city || "",
    country: c.country,
    bio: c.bio,
    image: c.social?.github
      ? `https://github.com/${c.social.github}.png`
      : "",
    url: `/champions/${c.id}`,
    type: c.type,
    social: c.social || {},
    activities: c.activities || [],
    activitiesCount: c.activities?.length || 0,
  };
}
