# Road to 10

A golf caddie that lives on the phone's home screen. Plain files, no build step, no server.

- Picks a club, a target, a reason and a safe miss from the player's own logged shots, wind, cold, hills and trouble.
- Logs a round shot by shot or a whole hole at a time, and learns from it.
- Pulls stills from swing videos and draws a ball tracer. It follows the ball by itself against open sky, and the player taps it where it can't be seen.
- Keeps everything on the phone. **No scores or personal details belong in this repository.** They go in through a private file, opened in the app.

## Put it online with GitHub Pages

1. Make a new public repository, for example `road-to-10`.
2. Upload everything in this folder, keeping the folders as they are.
3. Settings, Pages, Deploy from a branch, `main`, `/ (root)`, Save.
4. The address is `https://YOUR-NAME.github.io/road-to-10/`.

After changing any file, raise the version near the top of `sw.js` (for example from `road10-3` to `road10-4`), so phones fetch the new one.

## Put it on an iPhone

1. Open the address in Safari.
2. Share, then Add to Home Screen.
3. Open it from the home screen, then load the private file from there. Safari and the home screen app keep separate storage.
4. Allow location when it asks.

## The AI key

The AI is optional. Without a key, or when it is slow or out of reach, the app's own rules give the pick at once.

Make a separate key just for this app at platform.claude.com and give it its own spending limit. The key stays on the phone: it is not in the code, the exports or the shared rounds. **A key kept in a web app can be read by someone holding the unlocked phone.** If the phone is lost, delete the key at platform.claude.com.

## Where things come from

- Heights, trees, greens and bunkers: US Geological Survey height scans of North Carolina, 2017, public domain. Talamore uses the coarser national 10 meter set, hole shapes read off satellite pictures, and trees from the canopy height map by Meta and the World Resources Institute (CC BY 4.0).
- Weather: US National Weather Service. Satellite pictures: NC OneMap and the USGS National Map. All free, no key.
- Course cards: GolfPass and 18Birdies, read December 2026. Check them against the tee signs.
- Lettering: Barlow, under the SIL Open Font License in `fonts/`.

The notes format is in [CLAUDE-NOTES-FORMAT.md](CLAUDE-NOTES-FORMAT.md).

This is a practice and planning tool. In a round that counts for a handicap, switch on posting mode, which keeps to distances and hides advice.
