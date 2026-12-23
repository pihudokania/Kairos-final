// Made-up data for "Try the demo". Never saved to an account.
import { at, blankState, MIN, newId } from './logic.js';

const step = (n, est, core = 1, done = 0) => ({ id: newId('s'), n, est, core, done, skip: 0 });

export function sampleState() {
  const M = [
    { id: 'react', n: 'React full-stack project', pr: 'critical', due: at(1, 23, 59), c: 0, subs: [step('Research and setup', 45, 1, 1), step('Project structure', 30, 1, 1), step('Navbar and routing', 40, 1, 1), step('Login and signup', 75), step('Dashboard screens', 90), step('Connect the API', 135), step('Test and deploy', 60), step('README and polish', 30, 0)] },
    { id: 'design', n: 'Design systems assignment', pr: 'high', due: at(3, 17), c: 1, subs: [step('Audit existing screens', 40, 1, 1), step('Colour and type tokens', 45), step('Build components', 90), step('Accessibility check', 35, 0)] },
    { id: 'model', n: 'Image classification model', pr: 'medium', due: at(5, 23, 59), c: 2, subs: [step('Load and clean data', 45), step('Train a baseline', 90), step('Tune for accuracy', 75, 0), step('Write the notebook', 60)] },
    { id: 'schema', n: 'Database schema design', pr: 'high', due: at(-2, 23), doneAt: at(-4, 22, 35), c: 3, subs: [step('ER diagram', 60, 1, 1), step('Write tables', 45, 1, 1), step('Add indexes', 60, 1, 1)] },
    { id: 'physics', n: 'Physics lab report', pr: 'medium', due: at(-8, 18), doneAt: at(-8, 22, 5), c: 4, subs: [step('Write report', 50, 1, 1)] }
  ];
  // days ago, hour, minutes, mission, step
  const history = [[8, 21, 65, 4, 0], [7, 20, 35, 3, 0], [7, 21, 35, 3, 0], [6, 20, 50, 3, 1], [5, 21, 45, 3, 2], [4, 22, 35, 3, 2], [3, 20, 55, 0, 0], [3, 21, 30, 0, 1], [2, 20, 60, 0, 2], [1, 17, 50, 1, 0], [1, 21, 25, 0, 3]];
  const L = history.map(([days, hour, min, mi, si]) => {
    const u = M[mi].subs[si];
    const t = at(-days, hour);
    if (u.done) u.doneAt = t + min * MIN;
    return { m: M[mi].id, s: u.id, t, min };
  });
  const free = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, d % 6 ? [17, 18, 20, 21, 22] : [10, 11, 12, 16, 17, 18, 20, 21]]));
  return { ...blankState(), M, L, free };
}
