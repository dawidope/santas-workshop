# Santa's Workshop

**A Christmas game for the whole family, played with real toys: phones write letters to Santa, a tablet elf packs them, the TV is the North Pole, and Santa steers the sleigh over the world.**

[Live site](https://the-north-pole.netlify.app) · [Try it alone on one laptop](https://the-north-pole.netlify.app/demo)

https://github.com/user-attachments/assets/64ec3f0e-409d-4d05-aa99-af951733bd59

![The demo on one laptop: the phone writes a letter, the elf's tablet packs it, the TV is the North Pole, and Netlify Server runs all three.](media/demo.jpg)

Built for **[Netlify Unwrapped](https://www.netlify.com/unwrapped/)**, Netlify's December 2026 hackathon (Week 1 track, *Games*, featured primitive: *Netlify Server*).

## What it is

The app is the "system" behind a game of Santa's workshop under the Christmas tree, the way a till is behind a game of shop. The children play with real toys; the screens give them jobs, sounds and a bit of magic.

1. **Letters (a phone).** A child picks one to three toys from pictures (the names are read aloud) and sends the letter to Santa.
2. **The elf (a tablet).** A bell rings. The elf reads the letter, finds the toys under the tree, taps each one, wraps the parcel and puts it in the sleigh.
3. **The North Pole (the TV).** Letters drop onto the board and the sleigh fills up. When it is full, everyone shouts "Ho ho ho!" and the sleigh takes off.
4. **Santa (a phone).** Santa steers the sleigh over a map of the world to every child's country, drops the gifts, then carries the family's parcels to their owners.
5. **Thank you.** Each child leaves as many cookies as they got toys, and carrots for the reindeer, on a plate that shows up on the TV.

Meanwhile letters keep coming from children around the world (Mateo, 6, Mexico: "¡Feliz Navidad!"). The elf packs them with real toys too, and they fly to their countries in the same sleigh. Counting, flags and Christmas greetings in other languages come along for free.

No accounts, no login, free. English and Polish.

## Try it in 2 minutes

1. Open [/demo](https://the-north-pole.netlify.app/demo) on a laptop and press **Start the demo**. One page shows the phone, the elf's tablet and the TV of one workshop.
2. On the phone, pick a few toys and press **Send to Santa**. The letter lands on the TV and rings on the tablet.
3. On the tablet, open the letter, tap each toy and put the parcel in the sleigh. Letters from children around the world arrive as well.
4. When the sleigh is full, press **Take off!**, then switch the phone to **Be Santa** and steer the sleigh to each country.
5. Optional: scan the QR code with a real phone to join the same workshop.
6. **Play for real** (top right) takes you to the start screen, where you open a workshop for your own family.

For a real game, open the [home page](https://the-north-pole.netlify.app) on the TV or laptop, press **Open a workshop** and join it from the other devices with its code (for example `PINE-427`) or the QR code.

## How it works

A Vite + React single-page app on Netlify's CDN, and one Netlify Server backend (`netlify/server/index.ts`, Hono) that owns `/api/*` and the `/ws/:code` WebSocket. The server is the North Pole: it runs every workshop.

- **One room per workshop.** Every device in a workshop holds a WebSocket to the server. Devices send commands ("send this letter", "packed", "take off"); the server applies them with one pure reducer (`shared/reducer.ts`, the same code the tests run) and sends the new state to every screen. No device trusts another.
- **The flight.** The server plans the route, runs the clock and judges every drop. Santa's steering goes from Santa's phone through the server to the TV live (rate-limited to 15 messages a second). If Santa's phone goes to sleep or stops steering, the server's autopilot takes over the reins and finishes the round.
- **Children from around the world.** Server-side bots write letters from virtual children in other countries, so one family (or one judge) always has letters to pack. A shared counter shows the gifts packed today in every workshop.
- **Survives restarts.** Workshops live in the server's memory as a cache and are saved to Netlify Blobs (debounced), so a game resumes after a restart, a scale-to-zero or a phone that slept. A device rejoins its seat by its device id.
- **Codes and cleanup.** A workshop code is a Christmas word and three digits (`WORD-ddd`, 12,288 codes). A family workshop expires 7 days after its last change, a demo after 2 hours; the server sweeps expired ones at start and every 6 hours.
- **Limits.** 20 new workshops and 30 code lookups per IP in a sliding window, at most 12 screens per workshop, and a command budget per socket.

## Screens

![The start screen: open a workshop, join one with a code, or try the demo.](media/start.jpg)

## Built with

Vite, React 19, TypeScript, Hono, Web Audio, the Web Speech API, Netlify Server, Netlify Blobs, Vitest.

All illustrations (toys, sleigh, reindeer, flags) are hand-written SVG made for this project, and all sounds are synthesised with Web Audio (no audio files). Fonts (Bagel Fat One, Jost) are SIL OFL; the world map comes from Natural Earth (public domain). See [CREDITS.md](CREDITS.md).

## Project layout

```
src/        the app: screens for each role, art (SVG), sound, voice, i18n
server/     the HTTP API, WebSocket hub, Blobs store, world counter, sweep, rate limits
shared/     protocol, game rules, the reducer and the world-letter bots used by both sides
netlify/    the Netlify Server entry point
scripts/    smoke tests over HTTP/WebSockets, screenshot helper, map and font builders
```

## Run locally

Needs Node 24 and the [Netlify CLI](https://docs.netlify.com/cli/get-started/) 27.17 or newer.

```
npm install
npm run dev     # netlify dev --port 8893 (Netlify Server + local Blobs sandbox, Vite on 5174)
npm test        # vitest run
npm run build   # tsc -b && vite build
BASE=http://localhost:8893 node scripts/smoke.mjs   # one full round over HTTP and WebSockets: SMOKE PASSED
```

Open **http://localhost:5174** (Vite), not 8893: `netlify dev` sends every path that is not a static file to the Netlify Server handler, so deep links (`/w/PINE-427`, `/demo`) only work through Vite, which proxies `/api` and `/ws` (WebSockets included) to the server on 8893 (override with `NETLIFY_DEV_URL`).

## License

[MIT](LICENSE)
