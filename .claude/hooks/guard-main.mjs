// PreToolUse hook (Bash): work happens on branches; `main` changes only with the user's approval.
// Any command that would change main (commit/merge/rebase/reset on main, push to main, merging a
// pull request on GitHub) returns permissionDecision "ask": Claude Code shows a prompt that only
// the user can accept. Everything else passes silently.
import { execFileSync } from 'node:child_process';

let input = '';
for await (const chunk of process.stdin) input += chunk;
let cmd;
let cwd;
try {
  const data = JSON.parse(input);
  cmd = String(data.tool_input?.command ?? '');
  cwd = data.cwd || process.cwd();
} catch {
  process.exit(0);
}
if (!/\b(git|gh)\b/.test(cmd)) process.exit(0);

let branch = '';
try {
  branch = execFileSync('git', ['branch', '--show-current'], { cwd, encoding: 'utf8' }).trim();
} catch {
  process.exit(0); // not a git repository
}
// A compound command may switch to main before acting on it.
const onMain = branch === 'main' || /\bgit\s+(checkout|switch)\s+(-\S+\s+)*main\b/.test(cmd);

const reasons = [];
const segments = cmd.split(/&&|\|\||;|\n|\|/).map((s) => s.trim());
for (const seg of segments) {
  const git = seg.match(/^(?:\S+=\S+\s+)*git\s+(?:-C\s+\S+\s+|-c\s+\S+\s+)*(\S+)(.*)$/);
  if (git) {
    const [, sub, rest] = git;
    if (onMain && ['commit', 'merge', 'rebase', 'cherry-pick', 'revert', 'am', 'pull'].includes(sub)) {
      reasons.push(`« git ${sub} » modifierait main`);
    }
    if (onMain && sub === 'reset' && /--hard|--soft|--mixed|\bHEAD~|\b[0-9a-f]{7,}\b/.test(rest)) {
      reasons.push('« git reset » déplacerait main');
    }
    if (sub === 'push') {
      const args = rest.trim().split(/\s+/).filter(Boolean);
      const refspecs = args.filter((a) => !a.startsWith('-')).slice(1); // first non-flag = remote
      const all = args.some((a) => a === '--all' || a === '--mirror');
      const targetsMain = refspecs.some((r) => /(^|:)(refs\/heads\/)?main$/.test(r) || (r === 'HEAD' && onMain));
      if (all || targetsMain || (refspecs.length === 0 && onMain))
        reasons.push('« git push » enverrait des changements sur main');
    }
  }
  if (/^gh\s+pr\s+merge\b/.test(seg)) reasons.push('« gh pr merge » fusionnerait une pull request dans main');
  if (/^gh\s+api\b/.test(seg) && /(\/merges\b|refs\/heads\/main|\/pulls\/\d+\/merge)/.test(seg)) {
    reasons.push('« gh api » modifierait main sur GitHub');
  }
}

if (reasons.length) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'ask',
        permissionDecisionReason: `Règle du projet : on travaille sur des branches, main ne change qu'avec votre accord. ${[...new Set(reasons)].join(' ; ')}.`,
      },
    }),
  );
}
process.exit(0);
