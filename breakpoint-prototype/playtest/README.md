# BREAKPOINT playtest: facilitator materials

Status: draft for the owner. Nothing here has been used with a player yet.

| File | What it is |
|---|---|
| `SESSION_SCRIPT.md` | One page for the facilitator: running order, what to say, think-aloud prompts, what to watch for, who gets which version. |
| `PARTICIPANT_INFORMATION_AND_CONSENT.md` | Information sheet and consent form, for the owner to adapt and complete. |
| `ANALYSIS_PLAN.md` | Written before the test: what would point to a redesign of the planning half and what to the sandbox fallback. A draft for the owner and Claude to agree. |

## Running it

1. Build: `cd game && npm install && npm run build:playtest`. The page is in `game/dist-playtest/`: plain static files, with the fonts inside, which make no request to any other site. Put them on any static host, or on the phone you test with. The page is set up on screen (no URL options needed), so a host that only passes a `#hash` is fine.
2. Open the page on the phone. The first screen is the facilitator's: participant code, order of the two parts, pick variant. Press START SESSION and hand the phone over.
3. To reach the facilitator panel during a session (notes, end a part, export), press and hold the top edge of the screen, in the middle, for about a second and a half. The control is invisible.
4. At the end of every session, export the data from the last screen (or from the panel): **Copy data** puts it on the clipboard, **Download file** saves a `.jsonl` file. Do this before you close the page. Data is also kept in the phone's browser storage, and the first screen of the next session can copy or download everything stored. Browser storage can be lost (clearing site data, private browsing), so treat the exported file as the record.
5. Summarise sessions with `cd game && node scripts/playtest-summary.ts path/to/*.jsonl`.

## Where the data goes

The owner has not yet decided. For now the build keeps data on the phone only and exports it by hand. A hosted destination can be added as another "sink" without changing the game or the log's format. Until the owner decides, keep exported files off shared drives and out of the repository.

## What the log holds

A participant code, the order of the parts, the pick variant, the screen size, every touch on a column (where, what it would have done, whether it committed), timing and aim edits, the detonation hold, each result, time on each site, retries, the free-choice period, the ratings, and the facilitator's own typed notes. It holds no name, no user-agent string, no audio, video or photograph, and no free text from the participant.

## Things to know before the first session

- The rating questions are a draft written for this prototype, in `game/src/app/playtest/ratings.config.ts`. They are marked to be confirmed by the owner and are not from any published scale.
- Both parts use the same four sites, so whichever part comes second repeats sites the participant has seen. The analysis plan allows for this.
- The plans watch-only plays are in `game/src/app/playtest/watch-plans.ts`, and so are visible in the page's code. Do not leave browser developer tools open when you hand the phone over.
