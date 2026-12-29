set -euo pipefail
src=crates/verne/lower/proofs
out=legacy
mkdir "$out"
# Outside the generated target wrapper, import the same prelude names
# directly from the libraries that define them.
adapt_imports() {
  sed -E '
    /^from RattleGenerated.Prelude use ThisTarget/ {
      /inl/ i from std.Logic use inl, inr
      /true/ i from std.Bool use true, false
      /◌\|\|◌/ i from std.Bool use ◌||◌
      /eqb/ i from native.Bool use eqb, ltb
      /leb/ i from native.Bool use ltb, leb
      d
    }
    /^mod [A-Za-z]+ ⦃this_target : ThisTarget⦄ where$/d
    s/Rattle\.lower\.crate\.proofs\./sample./g
  '
}
for name in Args Operands Slots RevalMonad RevalLen; do
  adapt_imports < "$src/$name.antt" > "$out/$name.antt"
done

# Only init-other is imported from Reval. Its neighbours answer
# generated implementation goals unavailable to this standalone check.
sed -n '
  /^use Rattle.lower.specs.Reval as rv$/p
  /^from Prim.Native.Nat use ℕ/c from Prim.Native.Nat use ℕ
  /^from Prim.Native.Nat use suc$/p
  /^from std.Path use /s/, ap$//p
  /^from std.Path use ◌≡◌$/p
  /^from std.List use List,/c from std.List use List
  /^from Rattle.lower.specs.Scopes use /p
  /^    take_slot, take_global,/p
  /^pub init-other :/,/^$/p
' "$src/Reval.antt" > "$out/Reval.antt"

# Keep the pass induction and the original refinement predicate.
# Omit the old execution proof and its two direct imports.
sed -e '/^pub ended-runs :/,$d' \
    -e 's/, run_from-plain$//' \
    -e '/^from Rattle.eval.specs.Lemmas.Machine use s_eval_ir-flat$/d' \
    "$src/Refine.antt" | adapt_imports > "$out/Refine.antt"

# The theorem statement and proof below the replacement are verbatim.
cp "$here/control/OldRoot.antt" "$out/"
printf "\n" >> "$out/OldRoot.antt"
sed -n '/^pub lower-refines :/,$p' "$src/Refine.antt" >> "$out/OldRoot.antt"
grep -q '^pub lower-refines :' "$out/OldRoot.antt"
