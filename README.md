# Jake

[![Version](https://img.shields.io/github/v/tag/jesu-m0/jake?label=version)](https://github.com/jesu-m0/jake/tags)

Review your chess.com games with Stockfish on your own server: the move-by-move
"game review" of the paid plans, without paying and without AI. Every explanation
is plain chess logic (engine lines, material, threats) that you can read in the code.

<p align="center">
  <img src="docs/review.png" width="720" alt="Game review with the coach">
</p>
<p align="center">
  <img src="docs/play.png" width="240" alt="Playing a bot with the coach">
  <img src="docs/puzzles.png" width="240" alt="Puzzle worlds">
  <img src="docs/train.png" width="240" alt="Training modes">
</p>

> The interface is in English and Spanish: it follows your browser, and the
> account menu switches it.

## Features

- **Your games, automatically.** Link a chess.com username (public API, no key) and
  every new game is fetched and reviewed in the background. Any PGN can be imported
  too: chess.com doesn't publish games against its bots.
- **Game review.** Accuracy, move classes (book, brilliant, great, best… mistake,
  blunder, miss), the engine's lines, and a coach that explains each move. "Try it
  yourself" replays a position so you can find the better move.
- **Play bots with personality.** 22 bots in four tiers, each with its own openings,
  tastes and typical slips. An optional coach stops you on mistakes and shows the
  engine's top three moves with their class.
- **Puzzles** from the Lichess database: 12 themed worlds, levels and bosses, a
  Glicko-2 rating. Plus an openings trainer, your own mistakes as drills, puzzle
  rush and endgames.
- **Analysis board** with live Stockfish and an opening explorer.
- **Progress** over time, 31 boards and 29 piece sets.

## Run it

```bash
git clone https://github.com/jesu-m0/jake.git
cd jake
docker compose up -d
```

Open <http://localhost:3000> and link your chess.com username. On first start the
API builds its puzzle library from the Lichess database (about 100,000 puzzles;
it streams the full file, so expect several minutes). Puzzles aren't available
until it's done; everything else works meanwhile.

It's one container, so plain Docker works too:

```bash
docker run -d --name jake --restart unless-stopped \
  -p 3000:3000 -v jake-data:/data ghcr.io/jesu-m0/jake
```

To update: `git pull && docker compose pull && docker compose up -d`.

Data lives in the `jake-data` volume (SQLite). The analysis runs two Stockfish
processes; tune them with `ENGINE_THREADS` and `ENGINE_HASH_MB`.

## Users and login

Jake has no login screen. `AUTH_MODE` decides who you are:

- **`none`** (default): a single user, no login. Fine on a home network, or behind
  authentication you already have.
- **`proxy`**: several users, each with their own games. Put an authenticating
  reverse proxy in front (Authelia, Authentik, oauth2-proxy…) that sends the user
  in the `Remote-User` header. Jake trusts that header, so make sure the UI is
  only reachable through the proxy (for example, publish port 3000 on `127.0.0.1`).

## Configuration

Copy [`.env.example`](.env.example) to `.env`. All optional.

| Variable | What it does |
|---|---|
| `AUTH_MODE` | `none` or `proxy` (see above) |
| `AUTH_PROXY_USER_HEADER` · `…_EMAIL_HEADER` · `…_NAME_HEADER` | Headers read in proxy mode |
| `AUTH_LOGOUT_URL` | Shows a "log out" entry that goes there |
| `CHESSCOM_USER_AGENT` | chess.com asks API clients for a contact |
| `LICHESS_TOKEN` | Enables the Lichess opening explorer (token without scopes) |
| `ENGINE_THREADS` · `ENGINE_HASH_MB` · `ANALYSIS_MOVETIME_MS` | Stockfish |
| `ANALYZE_POLL_MS` | How often new games are fetched (0 = only when you open the app) |

## How it's built

- `api.jake/`: Express, SQLite, two Stockfish processes (one for the review queue,
  one for the live board). Everything else (sync, puzzles, classification) is in
  `src/core/`.
- `ui.jake/`: Next.js 14 and react-chessboard. The coach (`lib/coach.js`), threats
  and the control map are computed in the browser with chess.js.

Both run in the same container (`start.sh`). The UI proxies `/api/*` to the API, so
the browser only talks to one origin. To build the image yourself:
`docker compose up -d --build`.

**Translations.** Texts are written in Spanish inside `t('…')`, and that Spanish
text is the key: `ui.jake/lib/i18n/en-*.js` maps it to English, and a text with no
entry shows in Spanish. The rules are at the top of `ui.jake/lib/i18n.js`. From
`ui.jake/`, `node tools/check-i18n.mjs` lists missing entries and mismatched
`{placeholders}` (`--todo` finds text not wrapped in `t()` yet).

## Credits and licenses

Jake is [AGPL-3.0](LICENSE).

- [Stockfish](https://stockfishchess.org/) (GPL-3.0), installed from Debian in the API image.
- Puzzles: the [Lichess puzzle database](https://database.lichess.org/#puzzles) (CC0).
- Opening names: [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0).
- Board textures and piece sets come from [Lichess](https://github.com/lichess-org/lila)
  and keep their own licenses. Some are CC BY-NC-SA (non-commercial). See
  [`ui.jake/public/pieces/README.md`](ui.jake/public/pieces/README.md) and
  [`ui.jake/public/boards/README.md`](ui.jake/public/boards/README.md).

Not affiliated with chess.com or Lichess.
