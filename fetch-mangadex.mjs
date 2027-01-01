name: Fetch Nano Machine Data

on:
  workflow_dispatch:
  schedule:
    - cron: "0 3 * * 1"

permissions:
  contents: write

jobs:
  fetch:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: "22"

      - name: Fetch MangaDex JSON & Covers
        run: |
          set -euo pipefail
          node fetch-mangadex.mjs > output.json
          node -e '
            const fs = require("fs");
            const raw = fs.readFileSync("output.json", "utf8").trim();
            if (!raw) throw new Error("output.json is empty — check MANGA_ID in fetch-mangadex.mjs");
            const data = JSON.parse(raw);
            fs.mkdirSync("covers", { recursive: true });

            async function download(url, dest) {
              if (!url) return null;
              try {
                const res = await fetch(url, {
                  headers: { "User-Agent": "GitHubPagesMangaInfo/1.0" },
                });
                if (!res.ok) return null;
                const buf = Buffer.from(await res.arrayBuffer());
                fs.writeFileSync(dest, buf);
                return `./${dest}`;
              } catch {
                return null;
              }
            }

            (async () => {
              const covers = (data.coverImages || []).slice(0, 24);
              for (let i = 0; i < covers.length; i++) {
                const ext = (covers[i].url.split(".").pop() || "jpg").split("?")[0];
                const local = await download(covers[i].url, `covers/cover-${i}.${ext}`);
                if (local) covers[i].localUrl = local;
              }
              data.coverImages = covers;

              const recs = data.recommendations || [];
              for (let i = 0; i < recs.length; i++) {
                const local = await download(recs[i].coverUrl, `covers/rec-${i}.jpg`);
                if (local) recs[i].localCover = local;
              }
              data.recommendations = recs;

              fs.writeFileSync("output.json", JSON.stringify(data, null, 2));
            })();
          '

      - name: Commit output.json & covers
        run: |
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git add output.json covers
          git diff --staged --quiet || git commit -m "Update Nano Machine output.json and covers"
          git push
