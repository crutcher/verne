// Export a trusted Julia source file. The exporter runs the probes
// repeatedly to discover callees. Core selects the method at entry.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { julia } from "../evaluator/find";
import { markTables } from "../melt/counter";
import { type Type, methodId, verifyEntry } from "../melt/entry";
import { encodeImages, images } from "../melt/images";
import { examples } from "../melt/inputs";
import { dispatch, exported } from "../melt/pool";
import { type Code, loadData } from "../melt/values";

export function userEntry(root: Code, file: string, name: string, argc: number) {
  if (!/^[\p{L}_][\p{L}\p{N}_!]*$/u.test(name) || /^[tx]\d+$/.test(name))
    throw Error("Use a plain function name in Main. Names like t001 and x001 are reserved.");
  if (!Number.isSafeInteger(argc) || argc < 1) throw Error("Expected a positive number of Int64 arguments");
  if (!process.env.EVAL_WORK) throw Error("Set EVAL_WORK to a scratch directory");
  const dir = mkdtempSync(resolve(process.env.EVAL_WORK, "user-"));
  const ts = Array<Type>(argc).fill("Int64");
  const rows = new Set(Array.from({ length: 8 }, (_, i) => examples(ts, i).join(", ")));
  const probes = [...rows].map((args, i) => `t00${i}() = ${name}(${args})`);
  writeFileSync(dir + "/user.jl", readFileSync(file, "utf8") + "\n" + probes.join("\n") + "\n");
  const result = Bun.spawnSync([julia(), "-O1", "--startup-file=no", "--threads=1", "-C", "x86-64",
    resolve(import.meta.dir, "../definition/tools/export.jl"), "--batch", "user.jl", "."],
    { cwd: dir, env: { ...process.env, TMPDIR: dir }, stderr: "inherit" });
  const report = result.stdout.toString();
  const counts = report.match(/, (\d+) calls, (\d+) throws, 0 programs left out\b/);
  if (!result.success || !counts || +counts[1] + +counts[2] !== rows.size)
    throw Error("Expected the exporter to keep exactly the probes. See " + dir + "\n" + report.slice(-800));

  // Keep this one-off image out of the pool for the blind draw.
  images.User = dir + "/UserImage.antt";
  try {
    const boot = loadData(encodeImages(["User"]) + "/User");
    markTables(boot);
    const { entries } = exported("User", boot);
    const own = (row: { name: string; header: string }) =>
      row.name === name && row.header.includes(" @ Main user.jl:");
    const fn = [...entries.values()].find(own)?.f;
    if (!fn) throw Error("No exported body for " + name + " in " + file);
    const { state, args } = dispatch(root, boot, fn, ts, new Map());
    const selected = entries.get(methodId(state));
    if (!selected || !own(selected)) throw Error("Core did not select " + name + " in " + file);
    verifyEntry(state, args);
    return { state, name, ts, fn };
  } finally {
    delete images.User;
  }
}
