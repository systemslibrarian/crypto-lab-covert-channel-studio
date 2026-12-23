import { el } from './dom.js';
import { mountTimingChallenge } from '../student-challenge.js';

// The panel is mounted once and kept. The page draws every section again
// when a student comes back to it, and a new panel would throw away the
// student's program and results. Only a #share= link mounts a new panel,
// because the panel reads the shared program when it mounts.
let mounted = null;

// The panel shuts itself down when the browser leaves the page. If Back brings
// the same page to life again, the kept panel would never run another program,
// so forget it: opening the section then mounts a working one.
window.addEventListener('pagehide', () => { mounted = null; });

export function renderStudentChallengeView() {
  if (!mounted || location.hash.startsWith('#share=')) {
    mounted?.workspace.dispose();
    const node = el('section', { class: 'section student-workspace-host', id: 'challenge' });
    mounted = { node, workspace: mountTimingChallenge(node) };
  }
  return { node: mounted.node, refresh: null };
}
