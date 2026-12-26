/**
 * Closing keywords in prose (spill a469d9-round-rebase): GitHub reads `close`, `closes`, `closed`, `fix`,
 * `fixes`, `fixed`, `resolve`, `resolves` or `resolved` before `#N` (a colon between them too) as closing
 * issue N, wherever it stands in a PR's body or a commit's message. A body that said "closed #2525" in a
 * sentence closed nothing on purpose, yet `handoff.sh --yes` posted on #2525 and rewrote its actuals.
 *
 * A mention is meant when it stands on a line of its own (`Closes #N`, `Fixes: #N, #M`) or names an issue
 * the PR's title names (its own item); any other is prose, and `handoff.sh` stops on it, `--yes` or not.
 * Code spans and fenced blocks are skipped, as GitHub skips them.
 *
 *     gh api graphql ... --jq .data.repository.pullRequest | bun tools/typescript/src/closing_words.ts
 *
 * reads a PR as JSON (`title`, `body`, `commits.nodes[].commit.message`) on stdin, and prints each prose
 * mention a line (exit 1), or nothing (exit 0).
 */
import { readFileSync } from "node:fs";

const KEYWORD = /\b(close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s*:?\s+(?:[\w.-]+\/[\w.-]+)?#(\d+)\b/gi;
/** A line that is only closing references: `Closes #1`, `Fixes: #2, #3`, `Resolves #4 and #5.` */
const OWN_LINE = /^\s*[-*]?\s*(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s*:?\s+#\d+(?:\s*(?:,|and)?\s*(?:(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s*:?\s+)?#\d+)*\s*\.?\s*$/i;

/** One closing keyword that GitHub will act on and that reads as prose. */
export interface Mention {
  where: string;
  line: number;
  words: string;
  issue: number;
}

/** A text with its fenced blocks and code spans blanked (their lines kept, so line numbers hold). */
export function withoutCode(text: string): string {
  let fenced = false;
  return text.split("\n").map((line) => {
    if (/^\s*(```|~~~)/.test(line)) { fenced = !fenced; return ""; }
    return fenced ? "" : line.replace(/`[^`]*`/g, "");
  }).join("\n");
}

/** The closing keywords of one text that are prose: not on a line of their own, nor naming one of `own`. */
export function proseMentions(where: string, text: string, own: Set<number>): Mention[] {
  const out: Mention[] = [];
  withoutCode(text).split("\n").forEach((line, i) => {
    if (OWN_LINE.test(line)) return;
    for (const m of line.matchAll(KEYWORD)) {
      const issue = Number(m[2]);
      if (!own.has(issue)) out.push({ where, line: i + 1, words: m[0], issue });
    }
  });
  return out;
}

/** A PR as GitHub's GraphQL API gives it. */
export interface Pr {
  title: string;
  body: string | null;
  commits?: { nodes: { commit: { message: string } }[] };
}

/** Every prose mention in a PR's body and its commits' messages; its own items are those its title names. */
export function prMentions(pr: Pr): Mention[] {
  const own = new Set([...pr.title.matchAll(/#(\d+)/g)].map((m) => Number(m[1])));
  return [
    ...proseMentions("the body", pr.body ?? "", own),
    ...(pr.commits?.nodes ?? []).flatMap((c, k) => proseMentions(`commit ${k + 1}'s message`, c.commit.message, own)),
  ];
}

export function main(input: string): number {
  const found = prMentions(JSON.parse(input) as Pr);
  for (const m of found) console.log(`"${m.words}" in ${m.where}, line ${m.line}, would close #${m.issue}`);
  return found.length > 0 ? 1 : 0;
}

if (import.meta.main) process.exit(main(readFileSync(0, "utf8")));
