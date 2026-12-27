// Recreate the wide graphs. Work in fresh processes so whole images need
// only live for the duration of one method.
import { strict as check } from "node:assert";
import { readFileSync, writeFileSync } from "node:fs";
import { lot } from "../melt/draw";
import { encodeImages } from "../melt/images";
import { prepare, term } from "../melt/prepare";
import { loadCode } from "../melt/values";
import { selected } from "../melt-proved/trial";
import { specialise } from "../melt-proved/emit";
import { wire } from "../melt-proved/input";
import { generate } from "./generate";
import { trials } from "./trials";

const work = process.env.EVAL_WORK!;
const here = import.meta.dir;
const bench = here + "/../../../../bazel-bin/docs/frontier/rfc02/melt-proof/checker/bench/bench";

function rows(group: string) {
  const text = readFileSync(here + "/../melt-proved/rows/" + group + ".jsonl", "utf8");
  return text.trim().split("\n").map(line => JSON.parse(line))
    .filter(r => !r.first && r.accepted)
    .map(r => ({ ...r, key: group + (r.index + 1) }));
}

const picks = [...rows("blind"), ...rows("controls")];
function produce(key: string) {
  const r = picks.find(r => r.key === key)!;
  const { root } = loadCode(term + "/step");
  const entry = selected(root, r.group, r.index);
  check.equal(entry.name, r.name);
  const p = specialise(root, entry.state, entry.ts);
  const { data, graph, certificate, extraRows } = wire(p);
  check.deepEqual([p.made.blocks.length, graph, certificate, extraRows],
    [r.blocks, r.graph, r.certificate, r.extraRows], key);
  const bytes = Buffer.from(data);
  const result = Bun.spawnSync([bench], { stdin: bytes, stderr: "inherit" });
  check(result.success && result.stdout.toString() === "1\n", "checker refused " + key);
  writeFileSync(work + "/" + key + ".wire", bytes);
  trials(data, key, picks.indexOf(r), root, entry, p.made);
}

function baseline() {
  for (const r of rows("blind")) {
    let result = "printed";
    try {
      generate(r.key, work + "/" + r.key + ".wire", work + "/baseline");
    } catch (e) {
      if (!(e instanceof Error)) throw e;
      result = e.message.split("\n")[0];
    }
    console.log([r.index+1, r.name, r.blocks, result].join("\t"));
  }
}

if (import.meta.main) {
  const [mode, key] = process.argv.slice(2);
  if (mode === "one") produce(key);
  else if (mode === "baseline") baseline();
  else {
    check.equal(mode, "all");
    check.equal(rows("blind").length, 25);
    check.equal(rows("controls").length, 10);
    const images = encodeImages([...new Set(lot("blind").map(x => x.suite))]);
    const starts = prepare();
    writeFileSync(work + "/entries.json", JSON.stringify({ images, starts }));
    for (const r of picks) {
      const p = Bun.spawnSync(["bun", import.meta.path, "one", r.key], {
        env: { ...process.env, IMAGES: images, STARTS: starts }, stderr: "inherit",
      });
      check(p.success, r.key);
      console.log(r.key, r.name, r.blocks, "accepted");
    }
    writeFileSync(work + "/picks.json", JSON.stringify(picks));
  }
}
