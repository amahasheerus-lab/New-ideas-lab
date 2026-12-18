# BREAKPOINT playtest: facilitator materials

Status: in use. Two pilot sessions ran on 2026-12-12, P02–P04 on 2026-12-14 and the owner's own sessions under P05 on 2026-12-15. P02 and P03 count as pilots and P04 and P05 as check runs, and so do P06 (the owner, on a computer) and P07 (stopped after two sites), both on 2026-12-16. After the owner's notes on P05 the watch-only part was removed (the owner's decision). Then, before P06, the owner's own design, "Let the sun in", replaced the game's look and its pick (the owner's instruction). Counted sessions start at P08, and the owner's own tries use T codes (see `DECISIONS.md`). The final review (`council-review/FINAL_REVIEW.md`, 2026-12-17) recommends a frozen build without the hints on sites 02–04, and a restated Stage A gate, before P08. The owner adopted that gate the same day; its measures are in `ANALYSIS_PLAN.md`, and the frozen count build is `PLAN.md` item 11. The consent sheet still has blanks for the owner to complete. From 2026-12-18 the counted sessions are run remotely, by freelancers on Android, with the test app (`REMOTE_TESTING.md`); its information and consent are in the app, and the consent sheet above is for facilitated sessions only.

| File | What it is |
|---|---|
| `SESSION_SCRIPT.md` | One page for the facilitator: running order, what to say, think-aloud prompts, what to watch for. |
| `PARTICIPANT_INFORMATION_AND_CONSENT.md` | Information sheet and consent form, for the owner to adapt and complete. |
| `ANALYSIS_PLAN.md` | Written before the test: what would point to a redesign of the planning half and what to the sandbox fallback. Agreed by Claude, frozen from the first real session. |

## Running it

The build is published privately on the owner's Claude account as **BREAKPOINT playtest**: https://claude.ai/artifact/7zmTcnYRNpkzjwZckKU1ZT (slug `38a7a029-3732-49a3-bf17-a5c64bb0e752`, build 3eca0ee since 2026-12-16 00:16 UTC (page version 1797380218-ab83), the owner's design and the build counted sessions start on, from P06; d611c34 ran from 2026-12-15 14:04 UTC with no counted session, P05 ran 671749b, P02 to P04 96b9190 and the two pilot sessions a2693c2). Open it on the phone, signed in to Claude. A new build must be republished from `game/dist-playtest/` before it reaches the page.

The look review build is published privately as **BREAKPOINT looks**: https://claude.ai/artifact/PnsWPN4ubaXPzbGkYwdyBQ (slug `b890a560-15b7-4243-a809-b87248919ddb`, review build 1893581, from 2026-12-15). It is no longer used in sessions: the owner has chosen the look, so the optional look question was dropped. It saves the frame timing of each collapse played on it (look, site, frame gaps, screen size; no code and no name) to its own private database.

1. Build: `cd game && npm install && npm run build:playtest`. The page is in `game/dist-playtest/`: plain static files, with the fonts inside, which make no request to any other site. Put them on any static host, or on the phone you test with. The page is set up on screen (no URL options needed), so a host that only passes a `#hash` is fine.
2. Open the page on the phone. The first screen is the facilitator's: the participant code. Press START SESSION and hand the phone over; the game's title comes first.
3. To reach the facilitator panel during a session (notes, end a part, export), press and hold the top edge of the screen, in the middle, for about a second and a half. The control is invisible.
4. At the end of every session, check the last screen says "All saved" (or export the data from it or from the panel): **Copy data** puts it on the clipboard, **Download file** saves a file (inside the page it is named `.txt`, because that is the type the host allows; the content is still JSON Lines). Do this before you close the page. Data is also kept in the phone's browser storage, and the first screen of the next session can copy or download everything stored. Browser storage can be lost (clearing site data, private browsing), so treat the exported file as the record.
5. Summarise sessions with `cd game && node scripts/playtest-summary.ts path/to/*.jsonl`.

## Where the data goes

The owner's decision: the database of the private page this build is published as, on the owner's own Claude account, with sessions run in person on the owner's phone, signed in. Inside that page the build saves each session as it goes (a small header document and a few chunk documents per session; the screens say "Saving to your page: N of M events saved", and at the end "All saved"). Everywhere else (a plain browser, or anyone who is not the owner) there is no connection, and the phone keeps the data: "Saving on this phone only: use Copy at the end". Either way the phone also keeps its own copy, so **Copy data** at the end is the safety net. If a session was cut short, the first screen of the next session lists any stored session your page does not have all of, each with a **Save to page** button.

To read the saved data back as JSON Lines for the summary script: `cd game && node scripts/db-to-jsonl.ts chunks.json > all.jsonl` (the chunk documents as a JSON array), then `node scripts/playtest-summary.ts all.jsonl`.

## What the log holds

A participant code, the design's version, the screen size, every touch on the building (where, what it would have done, whether it committed), kicks and their aim, the button holds (the title's and the game's), each result, time on each site, retries, free play (whether they carried on, the sites they loaded and their results), the ratings, and the facilitator's own typed notes. It holds no name, no user-agent string, no audio, video or photograph, and no free text from the participant.

## Things to know before the first session

- The rating questions are in `game/src/app/playtest/ratings.config.ts`: plain-word items written for this prototype, confirmed by Claude on 2026-12-12 under the owner's delegation (the owner may still change them before the first real session). They are not from any published scale, and the log records their version.
- From P06 the session has one part, the full game on the four sites; in free play the participant may replay any of them.
- From build 3eca0ee the page is the owner's design; the earlier game is `game/classic.html` and is not in the playtest build.
- From build d611c34 the page holds no solution plans: the watch-only plans in `game/src/app/playtest/watch-plans.ts` are used by tests only. Still, do not leave browser developer tools open when you hand the phone over.
