import { writeFileSync } from "node:fs"
import { join } from "node:path"
import { blocks } from "./blocks"

export function tileImage(root: string, output: string) {
    const host = blocks(join(root, "native", "slab.txt"), 640)
    writeFileSync(output, `from Prim.Native.Nat use ℕ
from std.List use List, [], ◌∷◌
from openbase.TileFrame use S, Program, Row, lookup, line, go, stuck
use openbase.TileIntel as I

abbrev pub image : List Row
image = [
  ${host} ]

abbrev pub after : ℕ → S → S
after pc = line (lookup image pc).1

abbrev pub prog : Program
prog pc s =
  let row = lookup image pc in
  row.3 row.2 (after pc s)
`)
}

if (import.meta.main) tileImage(Bun.argv[2], Bun.argv[3])
