# Remote testing on Android: the BREAKPOINT test app

**Status:** in use from 2026-12-18. The owner decided that the counted sessions (P08 onwards) are played by freelancers the owner recruits, on their own Android phones, with no facilitator. Claude chose the defaults below under the owner's delegation, and the owner reads this page before it is used. This is not legal advice: check it against the rules that apply to you, for example data protection law.

The app is the frozen count build (log version 7), with a remote session flow instead of the facilitator's. The app's first screen shows the information and asks for consent. The tester stops the game part from the list of sites. Questions follow free play, and the last screen sends the results file from the phone. The game, its sites and its log are the same as on the playtest page.

## For the owner, step by step

1. **Get the app.** On GitHub, open the repository's **Actions** tab, then **Android test app**, then the latest run with a green tick. Under **Artifacts**, download **breakpoint-test-apk** while signed in. It is a zip holding `breakpoint-test-<commit>.apk`. Each artifact is kept for 30 days, and each push that changes the game builds a new one. Claude can also tell you which run to use.
2. **Recruit 8 to 12 first-time players.** They have never played or seen the game. They are 18 or over and have an Android phone running Android 8 or later. If possible, one of them has a small phone, around 360 x 640 points (an older or compact model). The payment is yours to set. Do not tie it to the score or to the answers: the app tells testers it does not depend on them.
3. **Give each tester a code:** P08, P09 and so on, one each, never reused. Keep the list of who has which code away from the results and out of the repository.
4. **Send each tester** the APK file, their code and the instructions below.
5. **Collect the files.** Each tester sends a file named like `breakpoint-playtest-P08-2026-12-20T10-15-00.txt`. Upload it to Claude in a chat, not into the repository. Claude reads each one within a day and reports the gate's measures (`ANALYSIS_PLAN.md`, the note of 2026-12-18).
6. **Delete the files** at the latest 3 months after the last session, as the app tells testers. For another period, tell Claude: the app's text changes, and a new APK is built.

## Instructions to send to each tester

> Thanks for testing BREAKPOINT, an early version of a mobile puzzle game. It takes about 20 to 25 minutes, in one sitting.
>
> 1. **Install:** open the APK file on your Android phone. If the phone asks, allow installing apps from this source (the setting is called "Install unknown apps"). If Play Protect offers to scan the app, let it, or choose "Install anyway". The app is called BREAKPOINT test.
> 2. **Start:** open the app, read the information, tick the three boxes, type your tester code (**[CODE]**) and tap START.
> 3. **Play as you would on your own.** There are no wrong answers: we are testing the game, not you. Please do not look anything up or ask anyone for help.
> 4. **Send:** at the end, answer the short questions, then tap SEND RESULTS and send us the file (attach it to your message here). If sending does not work, tap "Copy instead" and paste the text into your message.
> 5. **Uninstall:** once we have the file, you can uninstall the app.

## What the app shows: the information and consent (version remote-1)

The app's first screen, word for word. A test (`game/test/playtest-remote.test.ts`) checks that this page and the app agree.

**Thank you for testing BREAKPOINT, an early version of a mobile game about planning the demolition of a building. You are helping us test the game: you are not being tested. It takes about 20 to 25 minutes.**

### What you will do

Play the game for as long as you like, give a few quick ratings, carry on playing if you want to, and answer a few short questions at the end. Then send the results file to the organiser from the last screen.

### What is recorded

What you do in the game: where you touch, the choices you make, how long things take and the results. Your ratings and answers. The tester code the organiser gave you, in place of your name.

Nothing else: not your voice, your face, a video of your screen, your location, your contacts or your name. The file does hold your screen's size and your phone's model and Android version, so that phones can be told apart.

### What happens to the results

They stay on this phone until you send them. You send the file yourself, from the last screen, through the platform where you accepted this task.

The organiser keeps the file under your code only, analyses it with the help of Claude, an AI service from Anthropic, and deletes it at the latest 3 months after the last test session. Findings are described in summaries, which may quote short things you wrote, without your code.

### Your choices

Taking part is voluntary, and your payment does not depend on your score or on your answers. You may stop at any time without giving a reason: open the list of sites and choose I want to stop. You may skip any rating or question.

Until the findings are written up, you may ask the organiser to delete your results. Questions: message the organiser through the platform where you accepted this task.

**Before starting, the tester ticks all three boxes:**

- [ ] I have read the information above.
- [ ] I am 18 or over.
- [ ] I agree to take part and to my results being used as described.

**After free play, the questions** (version remote-1):

1. For each of sites 02 to 04 with three stars: "You earned three stars here. In a few words: why did your plan work?" (written). With none: "In a few words: what did you learn about how the buildings fall? (optional)"
2. Did any result seem random to you, as if it did not depend on what you did? (Yes / No / Not sure)
3. Were you ever unsure what you were supposed to do? (Yes / No / Not sure)
4. Did the charges ever go off before you meant them to? (Yes / No / Not sure)
5. Anything else you would like to tell us? (optional)

## What the app records

- **The same events as the playtest page** (`README.md`), under the tester's code.
- **The three consent ticks**, with the version of the information.
- **The phone's model and Android version**, from the app's user agent.
- **Why the game part ended**, for example the tester's own stop.
- **The answers to the questions.**

Nothing leaves the phone until the tester sends the file. The tests check that the page makes no request to any other site. If a tester's first start was interrupted (the app was closed), that start is saved too and goes into the same file.

## How it differs from a facilitated session

- **No facilitator, no think-aloud and no notes.** The reasons are written answers after free play. "Random", "lost" and charges going off early are the tester's own Yes answers. These are weaker evidence of reasoning than watching someone play and talk, so the analysis reports remote and facilitated sessions apart.
- **Ending the game part.** The tester stops it from the list of sites; in person, the facilitator ends it.
- **Consent.** There is no paper form: the ticks are in the app and recorded in the file.
