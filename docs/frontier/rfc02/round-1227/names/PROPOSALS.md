# Work worth filing

## A valid eight-byte type parameter turns into a TypeError at one extra wrapper

*Ran* [bits.jl](./round3/bits.jl) on Julia rc2. Start with 1. Apply `v = (v,)` 999 times, then put it in an immutable `Wrap{T}` with one field `x::T`. Julia accepts `Core.apply_type(Core.TypeEq, Wrap(v))` and `Base.type_parameter` of the resulting type is identical by `===` to the original parameter. It also accepts 998.

*Proved* in [Bits.accepts and rejects](./round3/src/Bits.antt). The definition’s `apply_type_row` accepts 998 and throws TypeError at 999 for every judge. The proof supplies the value and adds the wrapper declaration to the saved length image. It does not prove source translation. [One command](./round3/README.md#reproduce) checks both sides.

*Read* [Layout](../../definition/src/Layout.antt) 190–217 and [TypeRows](../../definition/src/TypeRows.antt) 307–316, 591–608. Running out in `is_bits_in` gives false. The wrapper sends this straight into the parameter test. The [flags reader](../../definition/src/Fields.antt) at 184 checks layout availability separately.

Give the bits predicate an explicit exhausted result. Start with the type parameter caller. Close when both inputs work or the deep one stops with a reason, and greater resources preserve completed results. Raising 1000 moves the failure. [Bits.short and enough](./round3/src/Bits.antt) cover every cutoff.

## Validate cached lookups against the rows they actually used

*Proved* in [Reuse](./round3/src/Reuse.antt). The same visited rows suffice even across unrelated worlds. The proof supplies no incremental engine. Store the rows alongside the result, including misses. After a file loads, compare cache hits against fresh lookups. Include a newly eligible exporter and a changed cell. A stale hit kills the implementation. If validation costs as much as searching on real images, retain just the dependency test for incremental compilation.

## Preserve provider order when taking an image

*Read* [export.jl](../../definition/tools/export.jl) 969–971, 998–999. The exporter sorts edges by module number. *Proved* in [Order](./src/Order.antt). The winning binder can expose that order even for equal types. *Guess.* Exporting both clients in [Order.jl](./Order.jl) together could lose information. Compare each binder before and after loading. Close the bug proposal if another part of the image preserves both answers. Otherwise store each client’s own provider order separately from stable module numbers.
