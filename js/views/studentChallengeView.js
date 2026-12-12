import { el } from './dom.js';
import { mountTimingChallenge } from '../student-challenge.js';

export function renderStudentChallengeView() {
  const node = el('section', { class: 'section student-workspace-host', id: 'challenge' });
  mountTimingChallenge(node);
  return { node, refresh: null };
}
