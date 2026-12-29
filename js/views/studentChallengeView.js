import { el } from './dom.js';
import { mountTimingChallenge } from '../student-challenge.js';

// The panel is mounted once and kept. The page draws every section again
// when a student comes back to it, and a new panel would throw away the
// student's program and results. The panel reads a #share= link by itself, when
// it mounts and whenever the address changes, and asks before it replaces a program.
let mounted = null;

// The panel shuts itself down when the browser leaves the page. If Back brings
// the same page to life again, the kept panel would never run another program,
// so forget it: opening the section then mounts a working one.
window.addEventListener('pagehide', () => { mounted = null; });

export function renderStudentChallengeView() {
  if (!mounted) {
    const node = el('section', { class: 'section student-workspace-host', id: 'challenge' });
    mounted = { node, workspace: mountTimingChallenge(node) };
  }
  return { node: mounted.node, refresh: null };
}
