# FIND ME — Love Stays Connected (Couples Edition)

## Couples game
- KSh20 unlocks 6 cycles.
- Each cycle has 10 CALM rounds: 12, 11, 10, 9, 8, 7, 6, 5, 4, 3 doors.
- 8 seconds per round.
- First 4 rounds contain no real Hider; the Finder is not told which rounds these are.
- Hider never selects a door. Server-generated hiding sequences are randomized and avoid simple patterns.
- Finder sees the doors; Hider sees `mascot-door.webp` and the vertical timer.
- Finder's correct-door reveal uses `mascot.webp`; wrong doors use `wrong.webp`.
- Round transitions zoom the Finder's doors and the Hider's mascot-door away before the next round begins.
- Background music uses `music.mp3` and loops during active game rounds.
- Roles alternate for all 6 cycles.
- No profiles, Game Power, ratings, difficulty cards, Brainrot/crowns or historical result UI.
- You Owe Me selection is mandatory but does not change gameplay.
- Names are mandatory and displayed in uppercase.
- One active game per participant. Unclaimed challenges do not expire.
- A claimed/played link cannot be claimed by another player.
- After cycle 6 the game is complete and the link is dead.

## Asset handling
All supplied PNG visual assets have been converted to WebP for the production frontend, while preserving the original base filenames and only changing the extension to `.webp`.

The 14 You Owe Me cards were resized to 800px square before WebP compression because they are displayed as cards on mobile/desktop and do not need their original 1254px dimensions.

`lost.png` was resized to 1200px wide before compression.

`music.mp3` was retained as supplied at 64 kbps; no unnecessary audio transcoding was applied.

`logo-tag.png` is deliberately not included because the Couples version uses `background.webp` throughout and does not use the logo-tag asset.

The previous optimized `opener-image.webp` is retained because the earlier Couples specification requires a 2-second opener. It was not present in the newest supplied assets zip.

## Supabase
The Couples edition uses isolated `couples_*` tables/RPCs and Edge Functions:
- `couples-game`
- `couples-mpesa`

The original FIND ME backend remains separate and is not deleted.

## Production
Deploy the contents of this package to the Couples Netlify site. The Supabase functions are already deployed separately.

## Netlify entry files
`index.html` loads `script.js` as the main game JavaScript file. `app.js` is retained as a duplicate source copy for compatibility/reference.
