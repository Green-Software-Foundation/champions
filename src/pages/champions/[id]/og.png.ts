import { ImageResponse } from "@vercel/og";
import ogBg from "@/assets/og-bg.png";
import {
  loadPublishableChampions,
  type ChampionRecord,
} from "@/lib/champions";

import fs from "fs";
import path from "path";

interface Props {
  params: { id: string };
  props: { champion: ChampionRecord };
}

function isSupportedImage(buf: ArrayBuffer): boolean {
  const bytes = new Uint8Array(buf.slice(0, 4));
  const isPng = bytes[0] === 0x89 && bytes[1] === 0x50;
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
  return isPng || isJpeg;
}

async function loadAvatar(github?: string): Promise<ArrayBuffer | null> {
  if (!github) return null;
  const urls = [
    `https://avatars.githubusercontent.com/${encodeURIComponent(github)}?s=256`,
    `https://github.com/${encodeURIComponent(github)}.png?size=256`,
  ];

  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const buf = await res.arrayBuffer();
      if (buf.byteLength > 0 && isSupportedImage(buf)) return buf;
    } catch {
      // try next URL
    }
  }
  return null;
}

export async function GET({ props }: Props) {
  const { champion } = props;

  // post cover with Image is pretty tricky for dev and build phase
  const background = fs.readFileSync(
    process.env.NODE_ENV === "development"
      ? path.resolve(ogBg.src.replace(/\?.*/, "").replace("/@fs", ""))
      : path.resolve(ogBg.src.replace("/", "dist/"))
  );

  const NunitoSemiBold = fs.readFileSync(
    path.resolve(
      "node_modules/@fontsource/nunito/files/nunito-latin-600-normal.woff"
    )
  );
  const NunitoBlack = fs.readFileSync(
    path.resolve(
      "node_modules/@fontsource/nunito/files/nunito-latin-900-normal.woff"
    )
  );

  const avatar = await loadAvatar(champion?.social?.github);

  const avatarNode = avatar
    ? {
        type: "img",
        props: {
          src: avatar,
          width: 256,
          height: 256,
          tw: "w-64 h-64 rounded-full mb-4",
        },
      }
    : {
        type: "div",
        props: {
          tw: "w-64 h-64 rounded-full mb-4 bg-white bg-opacity-20 flex items-center justify-center text-white text-6xl font-bold",
          children: (champion.firstName?.[0] || "?").toUpperCase(),
        },
      };

  // Astro doesn't support tsx endpoints so usign React-element objects
  const html = {
    type: "div",
    key: "og",
    props: {
      children: [
        {
          type: "img",
          props: {
            src: background.buffer,
            width: 1200,
            height: 630,
            tw: "absolute w-full top-0 left-0",
          },
        },
        {
          type: "div",
          key: "content",
          props: {
            children: [
              {
                type: "div",
                key: "title",
                props: {
                  children: [
                    avatarNode,
                    {
                      type: "h1",
                      props: {
                        children: `${champion.firstName} ${champion.lastName}`,
                        tw: "text-5xl font-bold text-white m-0",
                        style: {
                          fontFamily: "Nunito",
                        },
                      },
                    },
                    {
                      type: "p",
                      props: {
                        children: champion.role,
                        tw: "text-xl text-white m-0",
                        style: {
                          fontFamily: "Nunito",
                        },
                      },
                    },
                    {
                      type: "p",
                      props: {
                        children: champion.organization,
                        tw: "text-lg text-white m-0 opacity-70",
                        style: {
                          fontFamily: "Nunito",
                        },
                      },
                    },
                  ],
                  tw: "mb-4 flex flex-col items-center",
                },
              },
            ],
            tw: "relative z-10 text-center flex",
          },
        },
      ],
      tw: "w-full h-full flex items-center justify-center relative pb-20",
    },
  };

  return new ImageResponse(html, {
    width: 1200,
    height: 630,
    fonts: [
      {
        name: "Nunito",
        data: NunitoSemiBold.buffer,
        style: "normal",
        weight: 600,
      },
      {
        name: "Nunito",
        data: NunitoBlack.buffer,
        style: "normal",
        weight: 900,
      },
    ],
  });
}

export async function getStaticPaths() {
  const champions = loadPublishableChampions();
  return champions.map((champion) => ({
    params: { id: champion.id },
    props: { champion },
  }));
}
