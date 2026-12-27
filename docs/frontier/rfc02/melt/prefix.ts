// Run at most budget moves from an instance of the compiled entry.
// At a handoff the interpreter still owes the delivery or throw. At a
// resume it owes the first unspecialised move. No exit consumes that move.
import { type V } from "./values";
import { type Program, start, execute } from "./specialise";
import { stats } from "./counter";

export function prefix(p: Program, state: V, budget: number) {
  if (!Number.isSafeInteger(budget) || budget < 0) throw Error("invalid move budget");
  const pc = start(p, state), cost = stats();
  let moves = 0;
  if (pc.declined) return { state, moves, cost, why: "decline" };
  while (moves < budget) {
    const next = execute(pc, cost);
    if (!next) return { state, moves, cost, why: pc.handoff ?? "resume" };
    state = next;
    moves++;
  }
  return { state, moves, cost, why: "budget" };
}
