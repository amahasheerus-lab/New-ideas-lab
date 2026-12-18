/**
 * The remote playtest (the Android test app, `npm run build:android`): what a
 * tester reads and agrees to on the first screen, the questions at the end, and
 * sending the session file from the phone. There is no facilitator: the tester
 * reads, plays, answers and sends the file on their own.
 *
 * The information text is the one in `playtest/REMOTE_TESTING.md` (a test checks
 * that every paragraph there matches this file). Changing its meaning needs a new
 * `REMOTE_SHEET_VERSION`; changing the questions needs a new `REMOTE_QUESTIONS_VERSION`.
 */

export const REMOTE_SHEET_VERSION = 'remote-1';
export const REMOTE_QUESTIONS_VERSION = 'remote-1';

/** Shown on the first screen, above the full information. */
export const INTRO =
  'Thank you for testing BREAKPOINT, an early version of a mobile game about planning the demolition of a building. You are helping us test the game: you are not being tested. It takes about 20 to 25 minutes.';

/** The full information, in sections: a heading and its paragraphs. */
export const INFO: {head: string; paras: string[]}[] = [
  {
    head: 'What you will do',
    paras: [
      'Play the game for as long as you like, give a few quick ratings, carry on playing if you want to, and answer a few short questions at the end. Then send the results file to the organiser from the last screen.',
    ],
  },
  {
    head: 'What is recorded',
    paras: [
      'What you do in the game: where you touch, the choices you make, how long things take and the results. Your ratings and answers. The tester code the organiser gave you, in place of your name.',
      'Nothing else: not your voice, your face, a video of your screen, your location, your contacts or your name. The file does hold your screen\'s size and your phone\'s model and Android version, so that phones can be told apart.',
    ],
  },
  {
    head: 'What happens to the results',
    paras: [
      'They stay on this phone until you send them. You send the file yourself, from the last screen, through the platform where you accepted this task.',
      'The organiser keeps the file under your code only, analyses it with the help of Claude, an AI service from Anthropic, and deletes it at the latest 3 months after the last test session. Findings are described in summaries, which may quote short things you wrote, without your code.',
    ],
  },
  {
    head: 'Your choices',
    paras: [
      'Taking part is voluntary, and your payment does not depend on your score or on your answers. You may stop at any time without giving a reason: open the list of sites and choose I want to stop. You may skip any rating or question.',
      'Until the findings are written up, you may ask the organiser to delete your results. Questions: message the organiser through the platform where you accepted this task.',
    ],
  },
];

/** The three boxes a tester ticks before starting; all are needed. */
export const CONSENT: {id: string; text: string}[] = [
  {id: 'read', text: 'I have read the information above.'},
  {id: 'adult', text: 'I am 18 or over.'},
  {id: 'agree', text: 'I agree to take part and to my results being used as described.'},
];

/** The answers offered for the questions with a choice. */
export const CHOICES = [
  {v: 'yes', label: 'Yes'},
  {v: 'no', label: 'No'},
  {v: 'unsure', label: 'Not sure'},
] as const;
export type Choice = (typeof CHOICES)[number]['v'];

/** The questions with a choice, asked after free play (so they cannot change how anyone plays). */
export const CHOICE_QUESTIONS: {id: 'random' | 'lost' | 'accidental'; text: string}[] = [
  {id: 'random', text: 'Did any result seem random to you, as if it did not depend on what you did?'},
  {id: 'lost', text: 'Were you ever unsure what you were supposed to do?'},
  {id: 'accidental', text: 'Did the charges ever go off before you meant them to?'},
];

/** The written questions: one for each hint-free site the tester earned three stars on, or one general question if none. */
export const REASON_PROMPT = 'You earned three stars here. In a few words: why did your plan work?';
export const GENERAL_PROMPT = 'In a few words: what did you learn about how the buildings fall? (optional)';
export const OTHER_PROMPT = 'Anything else you would like to tell us? (optional)';
export const ANSWER_MAX = 500;

/**
 * Sends a session file from the phone: written to the app's cache, then handed
 * to Android's share sheet, so the tester picks the app to send it with. Outside
 * the Android app (a browser, the tests) it answers 'unavailable' and the caller
 * falls back to a download.
 */
export async function shareFile(name: string, text: string): Promise<'shared' | 'cancelled' | 'failed' | 'unavailable'> {
  if (!__BP_REMOTE__) return 'unavailable';
  const {Capacitor} = await import('@capacitor/core');
  if (!Capacitor.isNativePlatform()) return 'unavailable';
  const [{Filesystem, Directory, Encoding}, {Share}] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
  try {
    const w = await Filesystem.writeFile({path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8});
    await Share.share({title: 'BREAKPOINT test results', text: 'My BREAKPOINT test results', files: [w.uri], dialogTitle: 'Send your results'});
    return 'shared';
  } catch (e) {
    return /cancel/i.test(String((e as Error)?.message ?? e)) ? 'cancelled' : 'failed';
  }
}

/** The platform the app runs on ('android' in the test app, 'web' in a browser), for the session's first event. */
export async function platform(): Promise<string> {
  if (!__BP_REMOTE__) return 'web';
  const {Capacitor} = await import('@capacitor/core');
  return Capacitor.getPlatform();
}
