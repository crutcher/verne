// Generate questions from two ways to forward defaults. Read the checked
// table first. No output from Julia participates in choosing a question.
import { TOPICS } from "./given/rules_table.ts";
import { strict as assert } from "node:assert";

const names = ["U", "T"] as const;
type Local = (typeof names)[number];
const calls = ["f()", "f(1)", "f(1,1)"];
const directory = import.meta.dir;
const tables = [0, 1, 2, 3];
const seed = TOPICS.flatMap(topic => topic.entries).find(e => e.slug === "default_skips_method")!;
assert.equal(seed.verdict, "open");
if (Bun.argv[2] === "--source") {
  console.log(suite());
  process.exit(0);
}

function run(command: string[], input?: string): string {
  const proc = Bun.spawnSync(["timeout", "-k", "2s", "105s", ...command], {
    cwd: directory,
    env: { ...process.env, OPENBLAS_NUM_THREADS: "1" },
    stdin: input === undefined ? "ignore" : Buffer.from(input),
    stdout: "pipe",
    stderr: "pipe",
  });
  if (proc.exitCode !== 0) {
    throw Error(`${command.join(" ")} failed\n${proc.stderr}\n${proc.stdout}`);
  }
  return proc.stdout.toString().trim();
}

const checker = process.env.ANTT ?? "antt";
const options = ["-j", "2", "--process-memory", "4GiB"];
const source = "src/Defaults.antt";
const revision = "3933e3bbf12792e74e201196293b5445e3686f04";
const mount = (await Bun.file(`${directory}/antt-project.json`).json()).mounts.julia;
const git = ["git", "--no-optional-locks", "-C", mount];
assert.equal(run([...git, "rev-parse", "HEAD"]), revision);
assert.equal(run([...git, "status", "--porcelain", "--", "src", "antt-project.json"]), "");
run([checker, "check", ...options, "--no-advice", source]);
const matrix = run([checker, "nf", ...options, source, "matrix"]);

// A table number is a bit mask. Bit 0 adds the unary rival. Bit 1 adds
// the binary rival. Route 0 fills both defaults. Route 1 fills only x.
const rows = new Map<number, number[]>();
for (const term of matrix.split(" ∷ ")) {
  if (term === "[]") continue;
  assert.match(term, /^\([01], [01], [01], [123], [123], [123]\)$/);
  const [route, unary, binary, ...values] = term.slice(1, -1).split(", ").map(Number);
  const key = 2 * (unary + 2 * binary) + route;
  assert(!rows.has(key));
  rows.set(key, values);
}
assert.equal(rows.size, 8);

type Context = { table: number; call: number };
const contexts = tables.flatMap(table => calls.map((_, call) => ({ table, call })));
const values = (table: number, route: number) => rows.get(2 * table + route)!;
function rivals(table: number): string[] {
  const methods = [];
  if (table & 1) methods.push("f(::Int) = 2");
  if (table & 2) methods.push("f(::Int, ::Int) = 3");
  return methods;
}
function method(local: Local, fn = "f"): string {
  return `${fn}(x::T=1, y=(let ${local}=1; ${local} end)) where {T} = y`;
}
function pair(ctx: Context): string {
  const lines: string[] = [];
  for (const [local, fn] of [["U", "f"], ["T", "g"]] as const) {
    lines.push(method(local, fn), ...rivals(ctx.table).map(line => line.replace(/^f/, fn)));
  }
  const call = calls[ctx.call];
  lines.push(`println((${call}, ${call.replace(/^f/, "g")}))`);
  return lines.join("\n");
}

// Enumerate policies, then identify policies with the same 24 results.
// Each bit chooses a route for a local name. In the sensitivity check
// the bits can also depend on which rivals were installed later.
type Profile = { U: number[]; T: number[] };
function profiles(uniform: boolean): Profile[] {
  const unique = new Map<string, Profile>();
  for (let mask = 0; mask < (uniform ? 4 : 256); mask++) {
    function vector(offset: number): number[] {
      return tables.flatMap(t => {
        const bit = offset + (uniform ? 0 : 2 * t);
        return values(t, (mask >> bit) & 1);
      });
    }
    const profile = { U: vector(0), T: vector(1) };
    unique.set(JSON.stringify(profile), profile);
  }
  return [...unique.values()];
}

// Two questions count once if their answers split the same profiles into
// the same groups, even when they print different numbers. Renumber the
// groups by first occurrence to give the partition a canonical key.
type Question = Context & { about: Local | "equal"; answers: number[] };
function partition(answers: number[]): string {
  const labels = [...new Set(answers)];
  return answers.map(a => labels.indexOf(a)).join(",");
}
function questions(worlds: Profile[]): Question[] {
  return contexts.flatMap((ctx, i) => {
    const u = worlds.map(w => w.U[i]);
    const t = worlds.map(w => w.T[i]);
    return [
      { ...ctx, about: "U" as const, answers: u },
      { ...ctx, about: "T" as const, answers: t },
      { ...ctx, about: "equal" as const, answers: u.map((x, k) => Number(x === t[k])) },
    ];
  });
}
function survey(worlds: Profile[]): Question[][] {
  const groups = new Map<string, Question[]>();
  let constants = 0;
  for (const q of questions(worlds)) {
    if (new Set(q.answers).size < 2) {
      constants++;
      continue;
    }
    const key = partition(q.answers);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(q);
  }
  console.log(`${worlds.length} distinct profiles, ${constants} constant questions, ${groups.size} nonconstant partitions`);
  for (const group of groups.values()) {
    group.sort((a, b) => rivals(a.table).length - rivals(b.table).length);
    const q = group[0];
    const members = group.map(c => `${c.about}@${c.table}`).join(" ");
    console.log(`  ${calls[q.call]}  ${members}  answers of first member ${q.answers.join("")}`);
  }
  return [...groups.values()];
}

const worlds = profiles(true);
console.log(`Neighbouring entry ${seed.slug} is ${seed.verdict}. Each spelling has a fixed route.`);
const groups = survey(worlds);
const witness = groups.flat().find(q => q.about === "equal")!;
console.log("Smallest distinguishing pair by number of rivals");
console.log(pair(witness));

// These are readings for review. Test implication on the original groups.
// None of the sources used here explicitly permits a range of results.
function restrict(label: string, accepts: (p: Profile) => boolean): Profile[] {
  const live = worlds.map((p, i) => ({ p, i })).filter(({ p }) => accepts(p));
  if (!live.length) throw Error(`No compatible profile for ${label}`);
  const forced = groups.filter(group =>
    group.every(q => new Set(live.map(({ i }) => q.answers[i])).size === 1));
  const count = live.length === 1 ? "1 profile" : `${live.length} profiles`;
  console.log(`${label}  ${count}, ${forced.length}/${groups.length} original partitions forced`);
  return live.map(a => a.p);
}
restrict("No additional rule on forwarding", () => true);
const same = (p: Profile) => p.U.every((x, k) => x === p.T[k]);
const agree = restrict("Require agreement under renaming", same);
const index = contexts.findIndex(c => c.table === witness.table && c.call === witness.call);
restrict("Also require 1 for U on the selected probe", p => same(p) && p.U[index] === 1);
console.log("Remaining distinctions after requiring agreement alone");
survey(agree);
console.log("If later methods can affect the route");
survey(profiles(false));

// Print the instruction lists in AnTT's normal form notation. The definition
// at this revision numbers Int64 as type 16. Unknown shapes fail the run.
// Bool selects the generic wrappers even with Int rivals present.
function suite(): string {
  // The effectful variant is outside the finite family. It tests whether
  // dropping the purity restriction could change the role of a rival.
  const lines = [`module Seed\n${seed.program}\nend`, `
module Rebind
f(x, y::T=(x=2), z=(let U=1; U end)) where {T} = x
g(x, y::T=(x=2), z=(let T=1; T end)) where {T} = x
println((f(1), g(1)))
end`, String.raw`
module Instructions
operand(x::Core.SlotNumber) = "slot $(x.id)"
operand(x::Core.SSAValue) = "ssa $(x.id)"
operand(x::Int64) = "lit (bits (named 16 empty) $x)"
listing(xs) = join(xs, " ∷ ") * " ∷ []"
function statement(s)
    if s isa Core.ReturnNode
        return "return ($(operand(s.val)))"
    elseif s isa Expr && s.head == :call
        return "eval (call ($(listing(operand.(s.args)))))"
    elseif s isa Expr && s.head == :(=)
        lhs, rhs = s.args
        return "assign $((lhs::Core.SlotNumber).id) (arg ($(operand(rhs))))"
    end
    return "eval (arg ($(operand(s))))"
end
function showcode(f, types)
    println(listing(statement.(only(code_lowered(f, types)).code)))
end
end`];
  for (const table of tables) {
    for (const local of names) {
      lines.push(`module Specimen${table}${local}`, method(local), ...rivals(table),
        `println(join((${calls.join(", ")}), ","))`,
        "using ..Instructions",
        "Instructions.showcode(f, Tuple{})",
        "Instructions.showcode(f, Tuple{Bool})",
        "Instructions.showcode(f, Tuple{Bool,Bool})");
      if (table & 1) lines.push("Instructions.showcode(f, Tuple{Int})");
      if (table & 2) lines.push("Instructions.showcode(f, Tuple{Int,Int})");
      lines.push("end");
    }
  }
  return lines.join("\n") + "\n";
}

// All methods named f live in separate modules. Keep lowering and output as
// distinct checks. Even a route change with the same output would matter.
function observe(julia: string, bodies: string[]) {
  const program = `module Witness\n${pair(witness)}\nend\n${suite()}`;
  const lines = run([julia, "-O1", "--startup-file=no", "--threads=1", "-"], program).split("\n");
  const result = lines.shift();
  console.log(`${julia}  witness printed ${result}  ${seed.slug} printed ${lines.shift()}`);
  console.log(`  outside the family, reassignment without a rival printed ${lines.shift()}`);
  const seen: Profile = { U: [], T: [] };
  const routes = new Map<Local, number>();
  for (const table of tables) {
    for (const local of names) {
      const printed = lines.shift()!;
      const zero = lines.shift()!;
      const route = bodies.indexOf(zero);
      assert(route === 0 || route === 1, `Unmodelled wrapper: ${zero}`);
      assert.equal(lines.shift(), bodies[2]);
      assert.equal(lines.shift(), bodies[3]);
      if (table & 1) assert.equal(lines.shift(), bodies[4]);
      if (table & 2) assert.equal(lines.shift(), bodies[5]);
      console.log(`  table ${table}  local ${local}  call arity ${2 - route}  returns ${printed}`);
      if (routes.has(local)) assert.equal(routes.get(local), route, "The wrapper varies by table.");
      routes.set(local, route);
      assert.equal(printed, values(table, route).join(","));
      seen[local].push(...printed.split(",").map(Number));
    }
  }
  assert.equal(lines.length, 0);
  assert.equal(result, `(${seen.U[index]}, ${seen.T[index]})`);
  const profile = worlds.findIndex(w => JSON.stringify(w) === JSON.stringify(seen));
  assert(profile >= 0, "No fixed pair of routes can explain the outputs.");
  const differences = contexts.filter((_, i) => seen.U[i] !== seen.T[i]);
  console.log(`  profile ${profile + 1}, ${differences.length}/${contexts.length} renames change the return`);
}

if (Bun.argv.length > 2) {
  const codes = run([checker, "nf", ...options, source, "bodies"]);
  const bodies = codes.slice(1, -") ∷ []".length).split(") ∷ (");
  assert.equal(bodies.length, 6);
  for (const julia of Bun.argv.slice(2)) observe(julia, bodies);
}
