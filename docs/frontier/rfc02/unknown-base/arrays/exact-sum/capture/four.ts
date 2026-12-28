import { writeFileSync } from "node:fs"
import { join } from "node:path"
import { blocks } from "./blocks"

export function fourImage(root: string, output: string) {
    const baseline = blocks(join(root, "x86-64", "lanes4.txt"), 208)
    const host = blocks(join(root, "native", "lanes4.txt"), 416)
    writeFileSync(output, `from Prim.Native.Nat use ℕ
from std.List use List, [], ◌∷◌
from openbase.Block use Target, baseline, host
from openbase.FourFrame use S, Program, Row, lookup, line, go, stuck
use openbase.FourIntel as I

abbrev pub image : Target → List Row
image baseline = [
  ${baseline} ]
image host = [
  ${host} ]

abbrev pub after : Target → ℕ → S → S
after c pc = line (lookup (image c) pc).1

abbrev pub prog : Target → Program
prog c pc s =
  let row = lookup (image c) pc in
  row.3 row.2 (after c pc s)
`)
}

if (import.meta.main) fourImage(Bun.argv[2], Bun.argv[3])
