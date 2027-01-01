const MANGA_ID = "6e4805a6-75ab-462d-883c-4ddedb8e4df6";
const API = "https://api.mangadex.org";

async function getJson(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": "NodeMangaDexFetcher/1.0" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

function pickText(obj = {}) {
  return obj.en || obj["ko-ro"] || obj.ko || Object.values(obj)[0] || null;
}

async function main() {
  const mangaUrl =
    `${API}/manga/${MANGA_ID}` +
    `?includes[]=author&includes[]=artist&includes[]=cover_art`;

  const [{ data: manga }, recRes, coversRes] = await Promise.all([
    getJson(mangaUrl),
    getJson(`${API}/manga/${MANGA_ID}/recommendation`).catch(() => ({ data: [] })),
    getJson(`${API}/cover?manga[]=${MANGA_ID}&limit=100`).catch(() => ({ data: [] })),
  ]);

  const attr = manga.attributes;
  const rels = manga.relationships || [];

  const authors = rels
    .filter((r) => r.type === "author")
    .map((r) => r.attributes?.name)
    .filter(Boolean);

  const artists = rels
    .filter((r) => r.type === "artist")
    .map((r) => r.attributes?.name)
    .filter(Boolean);

  const tagsByGroup = (group) =>
    (attr.tags || [])
      .filter((t) => t.attributes?.group === group)
      .map((t) => t.attributes?.name?.en)
      .filter(Boolean);

  const coverImages = (coversRes.data || [])
    .filter((c) => c.attributes?.fileName)
    .map((c) => ({
      volume: c.attributes?.volume ?? null,
      url: `https://uploads.mangadex.org/covers/${MANGA_ID}/${c.attributes.fileName}`,
    }));

  const recIds = (recRes.data || [])
    .flatMap((r) => r.relationships || [])
    .filter((rel) => rel.type === "manga" && rel.id && rel.id !== MANGA_ID)
    .map((rel) => rel.id);

  const uniqueRecIds = [...new Set(recIds)].slice(0, 18);
  let recommendations = [];
  if (uniqueRecIds.length) {
    const params = new URLSearchParams();
    uniqueRecIds.forEach((id) => params.append("ids[]", id));
    params.append("includes[]", "cover_art");
    params.set("limit", String(uniqueRecIds.length));
    try {
      const recManga = await getJson(`${API}/manga?${params.toString()}`);
      recommendations = (recManga.data || []).map((m) => {
        const coverRel = (m.relationships || []).find((r) => r.type === "cover_art");
        const fileName = coverRel?.attributes?.fileName;
        return {
          id: m.id,
          title: pickText(m.attributes?.title),
          coverUrl: fileName
            ? `https://uploads.mangadex.org/covers/${m.id}/${fileName}.256.jpg`
            : null,
        };
      });
    } catch {
      recommendations = [];
    }
  }

  const links = attr.links || {};

  const output = {
    title: pickText(attr.title),
    alternativeTitles: (attr.altTitles || []).flatMap((t) => Object.values(t)),
    authors,
    artists,
    genres: tagsByGroup("genre"),
    themes: tagsByGroup("theme"),
    format: tagsByGroup("format"),
    readOrBuy: {
      raw: links.raw ?? null,
      engtl: links.engtl ?? null,
      bw: links.bw ?? null,
      amz: links.amz ?? null,
      ebj: links.ebj ?? null,
      cdj: links.cdj ?? null,
    },
    track: {
      anilist: links.al ?? null,
      myanimelist: links.mal ?? null,
      mangaupdates: links.mu ?? null,
      animeplanet: links.ap ?? null,
      novelupdates: links.nu ?? null,
      kitsu: links.kt ?? null,
    },
    description: pickText(attr.description),
    status: attr.status,
    date: attr.year ?? null,
    coverImages,
    recommendations,
  };

  console.log(JSON.stringify(output, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
