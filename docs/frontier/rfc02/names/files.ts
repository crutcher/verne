// The new programs about files: a file that is included stops half way, and a `try` around it goes on. Program `i` is drawn from `i` alone.
import { block, evaluate, expr, fail, load, put, say, scope, see, semi, seq, source, unit, type E, type Program } from "./programs";

export const COUNT = 1000;

/** `try ... catch ... end`, as one statement */
export const attempt = (body: E[], handler: E[]): E => expr("try\n" + source(body) + "\ncatch\n" + source(handler) + "\nend",
  "attempt " + seq(body) + " " + seq(handler));

// These run in whichever module the file is included into.
const variables = new Map([[8, "K"], [11, "X"], [12, "Y"]]);
const exists = (k: number) => expr("Main.Base.println(Main.Base.Int(Core.isdefined(@__MODULE__, :" + variables.get(k) + ")))", "has 0 " + k);
const evaluated = (k: number, e: E) => k ? evaluate(k, e) : expr("Core.eval(@__MODULE__, :(" + e.jl + "))", "evaluate 0 0 (" + e.term + ")");

export function program(index: number): Program {
  let seed = Math.imul(index + 91007, 0xc2b2ae35) >>> 0 || 1;
  function draw(n: number) {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    return (seed >>> 0) % n;
  }
  const pick = <T>(xs: T[]) => xs[draw(xs.length)];
  const name = () => pick([8, 11, 12]);
  const look = () => pick([exists(name()), exists(name()), see()]);
  const speak = () => say(51 + draw(9));
  // What stands at top level in a file. `deeper` is the path of a file that this one may include.
  const line = (deeper: number): E => {
    switch (draw(deeper ? 12 : 9)) {
      case 0: case 1: case 2: return put(2 + draw(5), name());
      case 3: return look();
      case 4: return speak();
      case 5: return block([speak(), look()]);
      case 6: return semi(put(2 + draw(5), name()), look());
      case 7: return evaluated(pick([0, 2, 5]), put(2 + draw(5), name()));
      case 8: return fail;
      case 9: return load(1, deeper);
      default: return attempt([load(1, deeper), look()], [look(), speak()]);
    }
  };
  const lines = (n: number, deeper: number) => Array.from({ length: n }, () => line(deeper));
  const leaf = lines(2 + draw(3), 0);
  if (draw(3)) leaf.splice(1 + draw(leaf.length), 0, fail);
  const files: Record<string, E[]> = { "part.jl": lines(2 + draw(4), 3), "leaf.jl": leaf };
  // sometimes the file has a module, which may be half done when it stops
  if (!draw(4)) files["part.jl"].splice(draw(3), 0, unit([put(3), ...lines(1 + draw(2), 3)], 40));
  if (!draw(3)) files["part.jl"].push(fail);
  const change = () => draw(3) ? load(pick([1, 1, 0]), 1) : evaluated(pick([0, 2, 5]), block([put(6, name()), ...(draw(2) ? [fail] : [])]));
  const inside = () => [...(draw(2) ? [look()] : []), change(), look(), ...(draw(2) ? [change(), look()] : []), ...(draw(4) ? [] : [fail])];
  const outcry = () => [look(), look(), ...(draw(4) ? [] : [load(1, 3)]), speak()];
  let main: E = attempt(inside(), outcry());
  if (!draw(3)) main = attempt([main, look(), change()], outcry());
  if (!draw(4)) main = scope([main, look()], draw(2) * 7);
  const root = [...(draw(2) ? [put(1, name())] : []), main, ...[8, 11, 12].map(exists), ...(draw(3) ? [] : [main]), look()];
  return { family: "caught", root: [unit(root)], files };
}
