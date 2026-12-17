#!/usr/bin/env node
// Check which songs from src/data/albums.json are on Apple Music, and write
// files you can use to build one big playlist from them.
//
//   node scripts/apple-music-check.mjs            # US store
//   node scripts/apple-music-check.mjs --country gb
//   node scripts/apple-music-check.mjs --fresh    # ignore the cache
//   node scripts/apple-music-check.mjs --year 2021 # one year only
//
// Uses Apple's public iTunes Search API (no key needed). Apple limits it to
// roughly 20 requests a minute, so a full run of ~700 songs takes a while;
// answers are cached in .cache/ so a rerun (or a resumed run) is quick.
//
// Writes to apple-music/:
//   report.csv        every track: status, what it matched, link
//   report.md         summary plus the lists of misses and "check these"
//   playlist.csv      Title,Artist,Album of every match, oldest year first
//                     (for TuneMyMusic / Soundiiz / SongShift imports)
//   playlist.txt      "Artist - Title" lines, same order
//   catalog-ids.json  Apple Music catalog song ids, for the MusicKit API
//
// Hand-checked verdicts live in scripts/apple-music-overrides.json.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const COUNTRY = (opt("--country") || "us").toLowerCase();
const ONLY_YEAR = opt("--year") ? Number(opt("--year")) : null; // check one year only (for testing)
const FRESH = args.includes("--fresh");
const GAP_MS = 3100; // stay under ~20 requests a minute

const OUT = path.join(ROOT, "apple-music");
const CACHE_FILE = path.join(ROOT, ".cache", `itunes-search-${COUNTRY}.json`);
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });

const albums = JSON.parse(fs.readFileSync(path.join(ROOT, "src/data/albums.json"), "utf8"));
const OVERRIDES_FILE = path.join(ROOT, "scripts", "apple-music-overrides.json");
const overrides = fs.existsSync(OVERRIDES_FILE) ? JSON.parse(fs.readFileSync(OVERRIDES_FILE, "utf8")) : {};
const cache = !FRESH && fs.existsSync(CACHE_FILE) ? JSON.parse(fs.readFileSync(CACHE_FILE, "utf8")) : {};
const saveCache = () => fs.writeFileSync(CACHE_FILE, JSON.stringify(cache));

// ---------- text matching ----------

const norm = (s = "") =>
  s
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[’‘`´]/g, "'")
    .replace(/\((feat|ft|with)[^)]*\)|\[(feat|ft|with)[^\]]*\]/g, " ")
    .replace(/\b(feat|ft|featuring)\.? .*$/g, " ")
    .replace(/[^a-z0-9' ]+/g, " ")
    .replace(/'/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^the /, "");

const stripExtras = (s = "") =>
  s.replace(/\s*[\(\[][^\)\]]*[\)\]]/g, " ").replace(/\s+-\s+(.*?)(version|mix|edit|remaster(ed)?|live|mono|stereo|single).*$/i, " ");

const tokens = (s) => new Set(norm(s).split(" ").filter(Boolean));

// Letter-pair similarity: forgives typos ("Elle Fitzgerald", "Ronnettes").
function bigramSim(x, y) {
  const pairs = (s) => {
    const m = new Map();
    const t = s.replace(/ /g, "");
    for (let i = 0; i < t.length - 1; i++) m.set(t.slice(i, i + 2), (m.get(t.slice(i, i + 2)) || 0) + 1);
    return m;
  };
  const A = pairs(x), B = pairs(y);
  let common = 0, total = 0;
  for (const [k, n] of A) { common += Math.min(n, B.get(k) || 0); total += n; }
  for (const n of B.values()) total += n;
  return total ? (2 * common) / total : 0;
}

function sim(a, b) {
  const x = norm(stripExtras(a)), y = norm(stripExtras(b));
  if (!x || !y) return 0;
  if (x === y) return 1;
  if (x.replace(/ /g, "") === y.replace(/ /g, "")) return 0.98;
  const A = tokens(stripExtras(a)), B = tokens(stripExtras(b));
  let common = 0;
  for (const t of A) if (B.has(t)) common++;
  // Every word of the shorter one appears in the longer one ("Dominick the Donkey" / "... Italian Christmas Donkey").
  const [small, big] = A.size <= B.size ? [A, B] : [B, A];
  if (small.size >= 2 && [...small].every((t) => big.has(t))) return 0.9;
  const fuzzy = Math.abs(x.length - y.length) <= 3 ? bigramSim(x, y) : 0;
  return Math.max((2 * common) / (A.size + B.size), fuzzy >= 0.8 ? fuzzy : 0);
}

const splitArtists = (s = "") =>
  s.split(/\s*(?:,|&|\/|\+|\band\b|\bwith\b|\bfeat\.?|\bft\.?|\bfeaturing\b|\bx\b|\bvs\.?)\s*/i).map((p) => p.trim()).filter(Boolean);

function artistSim(site, apple) {
  if (sim(site, apple) >= 0.9) return 1;
  const s = splitArtists(site), a = splitArtists(apple);
  if (!s.length || !a.length) return 0;
  // best match of the site's first-named artist, averaged with the share of site artists found
  const best = (name) => Math.max(...a.map((x) => sim(name, x)));
  const first = best(s[0]);
  const share = s.filter((n) => best(n) >= 0.8).length / s.length;
  return Math.max(first * 0.7 + share * 0.3, share);
}

const toSec = (d = "") => {
  const m = String(d).match(/^(\d+):(\d{2})$/);
  return m ? +m[1] * 60 + +m[2] : null;
};

function score(song, r, swapped = false) {
  const title = swapped ? song.songArtist : song.songTitle;
  const artist = swapped ? song.songTitle : song.songArtist;
  const t = sim(title, r.trackName);
  const a = Math.max(artistSim(artist, r.artistName), r.collectionArtistName ? artistSim(artist, r.collectionArtistName) : 0);
  const want = toSec(song.songDuration);
  const got = r.trackTimeMillis ? Math.round(r.trackTimeMillis / 1000) : null;
  const dur = want && got ? Math.abs(want - got) : null;
  let total = t * 0.6 + a * 0.4;
  if (dur !== null) total += dur <= 5 ? 0.05 : dur <= 20 ? 0.02 : dur > 90 ? -0.05 : 0;
  return { t, a, dur, total, swapped, r };
}

function classify(best) {
  if (!best) return "not found";
  // Reading the fields the other way round only counts when both match.
  if (best.swapped) return best.t >= 0.85 && best.a >= 0.75 ? "found" : "not found";
  if (best.t >= 0.85 && best.a >= 0.75) return "found";
  if (best.t >= 0.6 && best.a >= 0.75) return "check";            // right artist, title differs
  if (best.t >= 0.85 && best.a >= 0.4) return "check";            // right song, artist credit differs
  if (best.t >= 0.85) return "other artist";                       // only someone else's version
  return "not found";
}

// ---------- search ----------

let lastCall = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function search(term, limit) {
  const key = `${limit}|${term.toLowerCase()}`;
  if (cache[key]) return cache[key];
  const url = `https://itunes.apple.com/search?${new URLSearchParams({ term, entity: "song", media: "music", country: COUNTRY, limit: String(limit) })}`;
  for (let attempt = 0; attempt < 6; attempt++) {
    const wait = lastCall + GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();
    try {
      const res = await fetch(url);
      if (res.status === 403 || res.status === 429 || res.status >= 500) {
        process.stderr.write(`  ${res.status} from Apple, waiting a minute…\n`);
        await sleep(60_000);
        continue;
      }
      const data = await res.json();
      const slim = (data.results || []).filter((r) => r.kind === "song").map((r) => ({
        trackId: r.trackId, trackName: r.trackName, artistName: r.artistName,
        collectionArtistName: r.collectionArtistName, collectionName: r.collectionName,
        trackTimeMillis: r.trackTimeMillis, trackViewUrl: r.trackViewUrl?.replace(/[?&]uo=\d+/, ""),
        isStreamable: r.isStreamable, releaseDate: r.releaseDate?.slice(0, 10),
      }));
      cache[key] = slim;
      saveCache();
      return slim;
    } catch (e) {
      process.stderr.write(`  network error (${e.cause?.code || e.message}), retrying…\n`);
      await sleep(5000 * (attempt + 1));
    }
  }
  throw new Error(`Gave up on "${term}"`);
}

async function lookup(id) {
  const key = `id|${id}`;
  if (cache[key]) return cache[key];
  const wait = lastCall + GAP_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastCall = Date.now();
  const data = await (await fetch(`https://itunes.apple.com/lookup?id=${id}&country=${COUNTRY}`)).json();
  cache[key] = (data.results || []).filter((r) => r.kind === "song").map((r) => ({
    trackId: r.trackId, trackName: r.trackName, artistName: r.artistName, collectionName: r.collectionName,
    trackTimeMillis: r.trackTimeMillis, trackViewUrl: r.trackViewUrl?.replace(/[?&]uo=\d+/, ""),
  }));
  saveCache();
  return cache[key];
}

const queryText = (s) => norm(stripExtras(s)).split(" ").slice(0, 8).join(" ");
const firstArtist = (s) => splitArtists(s)[0] || s;

async function match(song) {
  const pool = [];
  const consider = (results) => {
    for (const r of results) pool.push(score(song, r), score(song, r, true));
  };
  const rank = { found: 3, check: 2, "other artist": 1, "not found": 0 };
  const better = (c, b) => !b || rank[classify(c)] > rank[classify(b)] || (rank[classify(c)] === rank[classify(b)] && c.total > b.total);
  const best = () => pool.reduce((b, c) => (better(c, b) ? c : b), null);
  const good = () => classify(best()) === "found";

  consider(await search(`${queryText(song.songTitle)} ${queryText(firstArtist(song.songArtist))}`, 15));
  if (!good()) consider(await search(queryText(song.songTitle), 50));
  if (!good() && toSec(song.songTitle) === null) consider(await search(queryText(song.songArtist), 50)); // fields may be swapped
  // Prefer a streamable version of the winner.
  const b = best();
  if (b && b.r.isStreamable === false) {
    const alt = pool.filter((p) => p.r.isStreamable !== false && classify(p) === classify(b)).sort((x, y) => y.total - x.total)[0];
    if (alt) return alt;
  }
  return b;
}

// ---------- run ----------

const ordered = [...albums].filter((a) => !ONLY_YEAR || a.yearId === ONLY_YEAR).sort((a, b) => a.yearId - b.yearId);
const rows = [];
const seen = new Map();
let i = 0;
const total = ordered.reduce((n, a) => n + (a.songs?.length || 0), 0);

for (const album of ordered) {
  for (const [n, song] of (album.songs || []).entries()) {
    i++;
    const key = `${norm(song.songTitle)}|${norm(song.songArtist)}`;
    let m = seen.get(key);
    if (m === undefined) {
      m = await match(song);
      seen.set(key, m);
    }
    let status = classify(m);
    const verdict = overrides[`${album.yearId}#${n + 1}`];
    if (verdict === "confirm" && m) status = "confirmed";
    else if (verdict === "reject") status = "not found";
    else if (typeof verdict === "number") {
      const [r] = await lookup(verdict);
      if (r) { m = { r, t: 1, a: 1, swapped: false }; status = "confirmed"; }
    }
    rows.push({ year: album.yearId, n: n + 1, song, m, status });
    process.stdout.write(`${process.stdout.isTTY ? "\r" : "\n"}[${i}/${total}] ${album.yearId} ${status.padEnd(12)} ${song.songTitle.slice(0, 40).padEnd(40)}`);
  }
}
process.stdout.write("\n");

// ---------- write files ----------

const csv = (v) => {
  const s = v === undefined || v === null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const line = (arr) => arr.map(csv).join(",");

fs.writeFileSync(
  path.join(OUT, "report.csv"),
  [
    line(["year", "track", "title", "artist", "duration", "status", "apple_title", "apple_artist", "apple_album", "apple_duration", "title_score", "artist_score", "fields_swapped", "apple_music_id", "apple_music_url"]),
    ...rows.map(({ year, n, song, m, status }) => {
      const r = m?.r;
      const keep = status !== "not found";
      const d = r?.trackTimeMillis ? Math.round(r.trackTimeMillis / 1000) : null;
      return line([
        year, n, song.songTitle, song.songArtist, song.songDuration, status,
        keep ? r.trackName : "", keep ? r.artistName : "", keep ? r.collectionName : "",
        keep && d ? `${Math.floor(d / 60)}:${String(d % 60).padStart(2, "0")}` : "",
        keep ? m.t.toFixed(2) : "", keep ? m.a.toFixed(2) : "", keep && m.swapped ? "yes" : "",
        keep ? r.trackId : "", keep ? r.trackViewUrl : "",
      ]);
    }),
  ].join("\n") + "\n",
);

const picks = [];
const picked = new Set();
for (const row of rows) {
  if (!["found", "confirmed", "check"].includes(row.status)) continue;
  if (picked.has(row.m.r.trackId)) continue;
  picked.add(row.m.r.trackId);
  picks.push(row);
}

fs.writeFileSync(
  path.join(OUT, "playlist.csv"),
  [line(["Title", "Artist", "Album"]), ...picks.map(({ m }) => line([m.r.trackName, m.r.artistName, m.r.collectionName]))].join("\n") + "\n",
);
fs.writeFileSync(path.join(OUT, "playlist.txt"), picks.map(({ m }) => `${m.r.artistName} - ${m.r.trackName}`).join("\n") + "\n");
fs.writeFileSync(
  path.join(OUT, "catalog-ids.json"),
  JSON.stringify({ storefront: COUNTRY, name: "Xmas Cards, every year", ids: picks.map(({ m }) => String(m.r.trackId)) }, null, 2) + "\n",
);

const count = (s) => rows.filter((r) => r.status === s).length;
const byYear = ordered.map((a) => {
  const ys = rows.filter((r) => r.year === a.yearId);
  const ok = ys.filter((r) => ["found", "confirmed", "check"].includes(r.status)).length;
  return `| ${a.yearId} | ${ys.length} | ${ok} | ${ys.length ? Math.round((ok / ys.length) * 100) : 0}% |`;
});
const listOf = (s, withMatch) =>
  rows.filter((r) => r.status === s).map(({ year, n, song, m }) =>
    `- ${year} #${n}: **${song.songTitle}** — ${song.songArtist}` +
    (withMatch && m ? ` → [${m.r.trackName} — ${m.r.artistName}](${m.r.trackViewUrl})${m.swapped ? " _(title/artist swapped in site data)_" : ""}` : ""),
  );

fs.writeFileSync(
  path.join(OUT, "report.md"),
  `# Apple Music availability (${COUNTRY.toUpperCase()} store)

Checked ${new Date().toISOString().slice(0, 10)} against Apple's public search API. ${rows.length} tracks on the site.

| Status | Tracks | Meaning |
| --- | --- | --- |
| found | ${count("found")} | Title and artist match |
| confirmed | ${count("confirmed")} | Checked by hand (scripts/apple-music-overrides.json) |
| check | ${count("check")} | Probably right, but the title or artist credit differs: worth a glance |
| other artist | ${count("other artist")} | Only someone else's recording of the song is there (left out of the playlist) |
| not found | ${count("not found")} | Nothing close |

The playlist files hold ${picks.length} songs ("found", "confirmed" and "check", duplicates removed), oldest year first.

## By year

| Year | Tracks | On Apple Music | |
| --- | --- | --- | --- |
${byYear.join("\n")}

## Check these (${count("check")})

${listOf("check", true).join("\n") || "_None._"}

## Only another artist's version (${count("other artist")})

${listOf("other artist", true).join("\n") || "_None._"}

## Not found (${count("not found")})

${listOf("not found", false).join("\n") || "_None._"}
`,
);

console.log(`found ${count("found")}, confirmed ${count("confirmed")}, check ${count("check")}, other artist ${count("other artist")}, not found ${count("not found")}`);
console.log(`playlist: ${picks.length} songs -> apple-music/`);
