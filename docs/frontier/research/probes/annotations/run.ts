// Tries to break every promise that Julia's Base makes with an annotation, and prints what broke.
//
//   bun run.ts [JULIA] [CALLS]
//
// JULIA is the 1.14.0-rc2 binary (default: `julia` on the PATH), CALLS how often fuzz.jl calls each method (3000).
// First fuzz.jl, over every method with a claim: started again behind one that crashed or took 20 seconds without
// a word. Then bounds.jl, against Base's own `@inbounds`: with every check made, and as a program runs. Then
// attacks.jl, the programs that were written for one claim each: compiled, and interpreted. Last seen.jl, what a
// program can see of the other annotations: in full, then for each flag the lines that differ.
import { join } from "node:path";

const [julia = "julia", calls = "3000"] = process.argv.slice(2);
const at = (name: string) => join(import.meta.dir, name);

async function run(flags: string[], file: string, args: string[], quietMs: number): Promise<{ out: string; end: string }> {
  const proc = Bun.spawn([julia, "--startup-file=no", ...flags, at(file), ...args], { stdout: "pipe", stderr: "ignore" });
  let out = "";
  let end = "";
  let timer: Timer | undefined;
  const wait = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      end = "no answer";
      proc.kill(9);
    }, quietMs);
  };
  wait();
  const text = new TextDecoder();
  for await (const part of proc.stdout) {
    out += text.decode(part, { stream: true });
    wait();
  }
  clearTimeout(timer);
  const code = await proc.exited;
  return { out, end: end || (code === 0 ? "" : `ended with ${proc.signalCode ?? code}`) };
}

const total = Number((await run(["--compile=min"], "fuzz.jl", ["0"], 60_000)).out.split("\n")[0]);
const broken: string[] = [];
let [tried, unfit, undefined_, made] = [0, 0, 0, 0];
async function part(from: number, to: number): Promise<void> {
  if (from > to) return;
  const { out, end } = await run(["--compile=min"], "fuzz.jl", [String(from), String(to), calls], 20_000);
  let last = from;
  let where = "";
  let call = "";
  let open = false;
  for (const line of out.split("\n")) {
    const [kind, n, ...rest] = line.split("\t");
    if (kind === "at") [last, where, call, open] = [Number(n), rest.join("\t"), "", true];
    if (kind === "call") call = rest.join("\t");
    if (kind === "broken") broken.push(rest.join("\t"));
    if (kind !== "done") continue;
    open = false;
    if (rest[0] === "undefined") undefined_++;
    else if (rest[0] === "0") unfit++;
    else [tried, made] = [tried + 1, made + Number(rest[0])];
  }
  if (!end) return;
  if (!open && last === from) throw new Error(`fuzz.jl doesn't start: ${end}`);
  broken.push(`${end}\t${where}\t${call}`);
  return part(last + 1, to);
}
// Four at a time, each with its own share.
const share = Math.ceil(total / 4);
await Promise.all([0, 1, 2, 3].map((i) => part(i * share + 1, Math.min((i + 1) * share, total))));
console.log(`## fuzz.jl: ${total} methods with a claim; ${made} calls of ${tried}; ${unfit} without fitting arguments, ${undefined_} not called`);
console.log(broken.sort().join("\n"));

const names = (await run([], "bounds.jl", [], 60_000)).out.trim().split("\n");
const lost: string[] = [];
let next = 0;
async function lane(): Promise<void> {
  for (let i = next++; i < names.length; i = next++) {
    const one = async (flags: string[]) => {
      const { out, end } = await run(flags, "bounds.jl", [String(i + 1)], 60_000);
      return end || out.trim();
    };
    const [checked, free] = [await one(["--check-bounds=yes"]), await one([])];
    if (checked === "BoundsError" && free !== checked) lost[i] = `${names[i]}\t${free}`;
  }
}
await Promise.all([lane(), lane(), lane(), lane()]);
const shown = lost.filter(Boolean);
console.log(`\n## bounds.jl: ${names.length} programs; ${shown.length} lose a BoundsError when checks may be dropped`);
console.log(shown.join("\n"));
for (const flags of [[], ["--compile=min"]]) {
  const { out, end } = await run(flags, "attacks.jl", [], 120_000);
  console.log(`\n## attacks.jl ${flags.join(" ")}\n${out.trimEnd()}${end ? `\n${end}` : ""}`);
}

const seen = async (flags: string[]) => (await run(flags, "seen.jl", [], 120_000)).out.trimEnd().split("\n");
const plain = await seen([]);
console.log(`\n## seen.jl\n${plain.join("\n")}`);
for (const flag of ["--math-mode=ieee", "--check-bounds=yes", "--check-bounds=no", "--inline=no", "-O0", "--compile=min"]) {
  const other = (await seen([flag])).filter((line, i) => line !== plain[i]);
  console.log(`\n## seen.jl ${flag}: what differs\n${other.join("\n")}`);
}
