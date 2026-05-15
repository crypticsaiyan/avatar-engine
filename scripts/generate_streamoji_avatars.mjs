#!/usr/bin/env node
// Streamoji Avatars API integration — auth, asset discovery, save, download.
// Reads STREAMOJI_CLIENT_ID / STREAMOJI_CLIENT_SECRET from env, then:
//   1. mints auth token
//   2. fetches asset catalog for each category
//   3. saves persona-matched doctor avatar configs
//   4. downloads each final GLB into frontend/public/avatars/
//
// Half-body appearance is achieved via camera framing in AvatarScene.jsx
// (position [0,1.5,2.2], lookAt [0,1.4,0]) — Streamoji exports full-body GLBs.
//
// Usage:
//   STREAMOJI_CLIENT_ID=... STREAMOJI_CLIENT_SECRET=... node scripts/generate_streamoji_avatars.mjs

import { writeFile, copyFile, mkdir } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const CLIENT_ID = process.env.STREAMOJI_CLIENT_ID;
const CLIENT_SECRET = process.env.STREAMOJI_CLIENT_SECRET;
if (!CLIENT_ID || !CLIENT_SECRET) {
  console.error("Missing STREAMOJI_CLIENT_ID / STREAMOJI_CLIENT_SECRET env vars.");
  process.exit(1);
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = resolve(__dirname, "..", "frontend", "public", "avatars");
const BACKUP_DIR = resolve(OUT_DIR, "backup");

const AUTH_URL = "https://us-central1-streamoji-265f4.cloudfunctions.net/getAuthToken";
const SAVE_URL = "https://us-central1-streamoji-265f4.cloudfunctions.net/saveAvatarConfig";
const ASSETS_URL = "https://glb.streamoji.com/api/assets";
const PROCESS_URL = "https://glb.streamoji.com/api/process";

async function getAuthToken() {
  const res = await fetch(AUTH_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Client-Id": CLIENT_ID,
      "Client-Secret": CLIENT_SECRET,
    },
    body: JSON.stringify({
      userId: "proxa-hackathon",
      userName: "Proxa Avatar Engine",
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(`Auth failed: ${res.status} ${JSON.stringify(data)}`);
  }
  return data.authToken;
}

async function fetchAssetsByType(authToken, type) {
  const params = new URLSearchParams({
    limit: "100",
    page: "1",
    filter: "viewable-by-user",
    type,
  });
  const url = `${ASSETS_URL}?${params.toString()}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${authToken}` },
  });
  if (!res.ok) {
    const body = await res.text();
    console.warn(`  assets type=${type} -> ${res.status}: ${body.slice(0, 200)}`);
    return [];
  }
  const json = await res.json();
  return json.data || [];
}

async function saveAvatar(authToken, avatarConfig) {
  const origin = process.env.STREAMOJI_ORIGIN || "http://localhost:3000";
  const res = await fetch(SAVE_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${authToken}`,
      Origin: origin,
      Referer: origin + "/",
    },
    body: JSON.stringify({ data: { avatarConfig } }),
  });
  const json = await res.json();
  // Response shape: { data: { success: true, avatarId: "..." } }
  const ok = res.ok && (json.success || json.data?.success);
  const avatarId = json.avatarId || json.data?.avatarId;
  if (!ok || !avatarId) {
    throw new Error(`Save failed: ${res.status} ${JSON.stringify(json)}`);
  }
  return avatarId;
}

async function downloadAvatar(authToken, avatarId, destPath, halfBody = true) {
  const origin = process.env.STREAMOJI_ORIGIN || "http://localhost:3000";
  const qs = `avatarId=${avatarId}${halfBody ? "&halfBody=true" : ""}`;
  const res = await fetch(`${PROCESS_URL}?${qs}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${authToken}`,
      Origin: origin,
      Referer: origin + "/",
    },
  });
  if (!res.ok) {
    throw new Error(`Download failed: ${res.status} ${await res.text()}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(destPath, buf);
  return buf.length;
}

function pickAt(arr, idx) {
  if (!arr || !arr.length) return null;
  return arr[idx % arr.length];
}

function pickGender(arr, gender, idx) {
  const filtered = arr.filter((a) => !a.gender || a.gender === gender || a.gender === "both");
  const pool = filtered.length ? filtered : arr;
  return pool[idx % pool.length];
}

function assetId(asset) {
  return asset?.id || null;
}

// Per-persona asset index table.
// Each doctor uses a distinct spread of indices across every category so
// the resulting GLBs look visually different from each other.
//
// dr_chen     — Asian female cardiologist (skin=2, jacket-occassionwear-01, glasses) — regenerated
// dr_morrison — older white male GP (skin=0, jacket-occassionwear-01, stubble) — regenerated
// dr_patel    — South Asian male oncologist (skin=4, jacket-occassionwear-02, glasses) — credits ran out; using backup GLB
// dr_williams — white female orthopedic surgeon (skin=1, jacket-occassionwear-02-blackwhite) — credits ran out; using backup GLB
const PERSONA_PICKS = {
  dr_chen: {
    gender: "female",
    faceShape: 0,  eyeShape: 4,  noseShape: 1, lipShape: 3,
    hair: 6,       top: 1,       bottom: 3,    shoes: 2,
    skin: 2,       hairColor: 7, eyeColor: 2,
    glasses: 0,    facialHair: false,
  },
  dr_morrison: {
    gender: "male",
    faceShape: 5,  eyeShape: 7,  noseShape: 5, lipShape: 6,
    hair: 12,      top: 1,       bottom: 6,    shoes: 1,
    skin: 0,       hairColor: 3, eyeColor: 0,
    glasses: false, facialHair: 2,
  },
  dr_patel: {
    gender: "male",
    faceShape: 3,  eyeShape: 2,  noseShape: 8, lipShape: 4,
    hair: 8,       top: 0,       bottom: 3,    shoes: 6,
    skin: 4,       hairColor: 0, eyeColor: 3,
    glasses: 1,    facialHair: false,
  },
  dr_williams: {
    gender: "female",
    faceShape: 7,  eyeShape: 1,  noseShape: 3, lipShape: 1,
    hair: 3,       top: 14,      bottom: 5,    shoes: 9,
    skin: 1,       hairColor: 5, eyeColor: 1,
    glasses: false, facialHair: false,
  },
};

async function buildConfig(authToken, personaId) {
  const picks = PERSONA_PICKS[personaId];

  const types = [
    "faceShape", "eyeShape", "noseShape", "lipShape",
    "hair", "top", "bottom", "shoes",
    "skin", "eye-color", "hair-color", "facial-hair", "glasses",
  ];

  const catalog = {};
  for (const t of types) {
    catalog[t] = await fetchAssetsByType(authToken, t);
  }

  const cfg = { gender: picks.gender };
  const set = (key, asset) => { const i = assetId(asset); if (i) cfg[key] = i; };

  set("faceShape",   pickGender(catalog.faceShape,   picks.gender, picks.faceShape));
  set("eyeShape",    pickGender(catalog.eyeShape,    picks.gender, picks.eyeShape));
  set("noseShape",   pickGender(catalog.noseShape,   picks.gender, picks.noseShape));
  set("lipShape",    pickGender(catalog.lipShape,    picks.gender, picks.lipShape));
  set("hair",        pickGender(catalog.hair,        picks.gender, picks.hair));
  set("top",         pickGender(catalog.top,         picks.gender, picks.top));
  set("bottom",      pickGender(catalog.bottom,      picks.gender, picks.bottom));
  set("shoes",       pickGender(catalog.shoes,       picks.gender, picks.shoes));
  set("skin",        pickAt(catalog.skin,            picks.skin));
  set("hair-color",  pickAt(catalog["hair-color"],   picks.hairColor));
  set("eye-color",   pickAt(catalog["eye-color"],    picks.eyeColor));

  if (picks.glasses !== false) {
    set("glasses", pickGender(catalog.glasses || [], picks.gender, picks.glasses));
  }
  if (picks.facialHair !== false && picks.gender === "male") {
    set("facial-hair", pickGender(catalog["facial-hair"] || [], "male", picks.facialHair));
  }

  return cfg;
}

async function backupExisting(personaId) {
  const src = resolve(OUT_DIR, `${personaId}.glb`);
  const dst = resolve(BACKUP_DIR, `${personaId}.glb`);
  try {
    await copyFile(src, dst);
    console.log(`  backed up → backup/${personaId}.glb`);
  } catch {
    // no existing file
  }
}

async function main() {
  await mkdir(BACKUP_DIR, { recursive: true });

  console.log("Minting auth token…");
  const authToken = await getAuthToken();
  console.log("  token len:", authToken.length);

  const personaIds = Object.keys(PERSONA_PICKS);

  for (const personaId of personaIds) {
    console.log(`\n=== ${personaId} ===`);
    await backupExisting(personaId);

    console.log("  fetching catalog…");
    const cfg = await buildConfig(authToken, personaId);
    console.log("  config:", JSON.stringify(cfg));

    const avatarId = await saveAvatar(authToken, cfg);
    console.log(`  avatarId = ${avatarId}`);

    const dest = resolve(OUT_DIR, `${personaId}.glb`);
    const bytes = await downloadAvatar(authToken, avatarId, dest, true);
    console.log(`  wrote ${dest} (${(bytes / 1024 / 1024).toFixed(1)} MB)`);
  }

  console.log("\nDone. Avatars saved to frontend/public/avatars/");
  console.log("Previous GLBs backed up to frontend/public/avatars/backup/");
}

main().catch((e) => { console.error(e); process.exit(1); });
