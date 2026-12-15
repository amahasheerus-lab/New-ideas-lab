/**
 * The look review build (`npm run build:review`): the ordinary game plus a row
 * of buttons, one per look, that redraws the game in that look at once. The
 * round, the plan and Retry are untouched, so Retry replays the same collapse in
 * another look. The fonts are bundled (no third-party font host) and the
 * build has no test hook. This module exists only in the review build.
 */
import '@fontsource/big-shoulders-display/latin-800';
import '@fontsource/big-shoulders-display/latin-900';
import '@fontsource/ibm-plex-mono/latin-500';
import '@fontsource/ibm-plex-mono/latin-700';
import '@fontsource/inter/latin-500';
import '@fontsource/inter/latin-600';
import '@fontsource/inter/latin-700';
import type {Look} from './looks/types.ts';

export interface ReviewApi {
  looks: Look[];
  current(): string;
  setLook(name: string): void;
}

export function startReview(api: ReviewApi): void {
  const bar = document.createElement('div');
  bar.className = 'lookbar';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Look');
  const buttons = api.looks.map((l) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = l.label;
    b.title = l.blurb;
    b.dataset.look = l.name;
    b.setAttribute('aria-pressed', String(l.name === api.current()));
    bar.append(b);
    return b;
  });
  bar.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-look]');
    if (!b) return;
    api.setLook(b.dataset.look!);
    for (const x of buttons) x.setAttribute('aria-pressed', String(x === b));
    // keep the choice across a reload
    const u = new URL(location.href);
    u.searchParams.set('look', b.dataset.look!);
    history.replaceState(null, '', u);
  });
  document.getElementById('goals')!.after(bar);
}
