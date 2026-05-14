#!/usr/bin/env node
// Streamoji Avatars API integration — auth, asset discovery, save, download.
// Reads STREAMOJI_CLIENT_ID / STREAMOJI_CLIENT_SECRET from env, then:
//   1. mints auth token
//   2. fetches asset catalog for `male` and `female`
//   3. saves 3 distinct doctor avatar configs
//   4. downloads each final GLB into frontend/public/avatars/
//
// Usage:
//   STREAMOJI_CLIENT_ID=... STREAMOJI_CLIENT_SECRET=... node scripts/generate_streamoji_avatars.mjs

import { writeFile } from "node:fs/promises";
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

async function downloadAvatar(authToken, avatarId, destPath) {
  const origin = process.env.STREAMOJI_ORIGIN || "http://localhost:3000";
  const res = await fetch(`${PROCESS_URL}?avatarId=${avatarId}`, {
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

function pick(arr, idx) {
  if (!arr.length) return null;
  return arr[idx % arr.length];
}

function pickByGender(arr, gender, idx) {
  const filtered = arr.filter((a) => !a.gender || a.gender === gender || a.gender === "both");
  return pick(filtered.length ? filtered : arr, idx);
}

async function buildPersonaConfigs(authToken) {
  // Fetch every category we care about so we can mix & match.
  const types = ["faceShape", "eyeShape", "noseShape", "lipShape", "hair", "top", "bottom", "shoes", "facial-hair", "glasses", "skin", "eye-color", "hair-color"];
  console.log("Fetching asset catalog…");
  const catalog = {};
  for (const t of types) {
    catalog[t] = await fetchAssetsByType(authToken, t);
    console.log(`  ${t}: ${catalog[t].length} assets`);
  }

  // Build 5 doctor configs that differ in gender / face / hair / clothing / accessories.
  const personas = [
    { id: "dr_chen", gender: "female", idx: 0, glasses: true },
    { id: "dr_morrison", gender: "male", idx: 1, glasses: false },
    { id: "dr_patel", gender: "male", idx: 2, glasses: true },
    { id: "dr_williams", gender: "female", idx: 3, glasses: false },
    { id: "dr_singh", gender: "male", idx: 4, glasses: false },
  ];

  const configs = personas.map((p) => {
    const cfg = { gender: p.gender };
    const setIf = (key, val) => { if (val && val.id) cfg[key] = val.id; };
    setIf("faceShape", pickByGender(catalog.faceShape, p.gender, p.idx));
    setIf("eyeShape", pickByGender(catalog.eyeShape, p.gender, p.idx));
    setIf("noseShape", pickByGender(catalog.noseShape, p.gender, p.idx));
    setIf("lipShape", pickByGender(catalog.lipShape, p.gender, p.idx));
    setIf("hair", pickByGender(catalog.hair, p.gender, p.idx));
    setIf("top", pickByGender(catalog.top, p.gender, p.idx));
    setIf("bottom", pickByGender(catalog.bottom, p.gender, p.idx));
    setIf("shoes", pickByGender(catalog.shoes, p.gender, p.idx));
    if (p.glasses) setIf("glasses", pickByGender(catalog.glasses, p.gender, 0));
    if (p.gender === "male") setIf("facial-hair", pickByGender(catalog["facial-hair"], p.gender, p.idx));
    return { id: p.id, config: cfg };
  });

  return configs;
}

async function main() {
  console.log("Minting auth token…");
  const authToken = await getAuthToken();
  console.log("  token len:", authToken.length);

  const personaConfigs = await buildPersonaConfigs(authToken);

  for (const p of personaConfigs) {
    console.log(`\n${p.id}: config =`, JSON.stringify(p.config));
    const avatarId = await saveAvatar(authToken, p.config);
    console.log(`  saved avatarId = ${avatarId}`);
    const dest = resolve(OUT_DIR, `${p.id}.glb`);
    const bytes = await downloadAvatar(authToken, avatarId, dest);
    console.log(`  wrote ${dest} (${bytes} bytes)`);
  }

  console.log("\nDone. Update personas/*.json avatarUrl to /avatars/<id>.glb if not already.");
}

main().catch((e) => { console.error(e); process.exit(1); });
