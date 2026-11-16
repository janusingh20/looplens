import { PROBLEMS } from '../content/problems';
import { href, type Route } from './route';

// The journey as an ordered list of stages, grouped the way the proposal's
// flow figure groups them: before, practice (examples, on your own, write
// the header), checkpoint, after.

export type GroupId = 'pre' | 'warm' | 'examples' | 'own' | 'header' | 'check' | 'post' | 'wrap';

export const GROUP_LABEL: Record<GroupId, string> = {
  pre: 'Pre test',
  warm: 'Warm up',
  examples: 'Examples',
  own: 'On your own',
  header: 'Write the header',
  check: 'Checkpoint',
  post: 'Post test',
  wrap: 'Wrap up',
};

export interface Stage {
  id: string;
  route: Route;
  /** full name, e.g. "Problem 6: Landing on the bound" */
  label: string;
  /** what the progress bar prints on the pip */
  pip: string;
  group: GroupId;
}

const roleGroup = (role: string): GroupId => (role === 'worked' || role === 'faded' ? 'examples' : role === 'independent' ? 'own' : role === 'header' ? 'header' : 'check');

export const STAGES: Stage[] = [
  { id: 'pretest', route: { name: 'pretest' }, label: 'Pre test', pip: 'Pre', group: 'pre' },
  { id: 'orientation', route: { name: 'orientation' }, label: 'Warm up: the phases of a for loop', pip: 'W', group: 'warm' },
  ...PROBLEMS.map((p, k) => ({ id: `problem-${k + 1}`, route: { name: 'problem', index: k + 1 } as Route, label: `Problem ${k + 1}: ${p.title}`, pip: String(k + 1), group: roleGroup(p.role) })),
  { id: 'checkpoint', route: { name: 'checkpoint' }, label: 'Checkpoint results', pip: 'R', group: 'check' },
  { id: 'posttest', route: { name: 'posttest' }, label: 'Post test', pip: 'Post', group: 'post' },
  { id: 'rule', route: { name: 'rule' }, label: 'Your rule for counting passes', pip: 'Rule', group: 'wrap' },
  { id: 'done', route: { name: 'done' }, label: 'Summary and checklist', pip: 'End', group: 'wrap' },
];

export function stageIndex(r: Route): number {
  const h = href(r);
  return STAGES.findIndex((s) => href(s.route) === h);
}

/** The first stage that isn't done: how far a learner may go (earlier stages stay open to revisit). */
export function frontier(done: boolean[]): number {
  const k = done.findIndex((d) => !d);
  return k < 0 ? STAGES.length - 1 : k;
}
