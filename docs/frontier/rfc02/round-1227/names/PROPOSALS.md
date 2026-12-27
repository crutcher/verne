# Work worth filing

## A positive answer can hide a missing export in a saved image

*Ran* [three lines](./round3/small.jl) in Julia rc2. In Main, which already uses Base, run

```julia
baremodule P; export +; const (+) = 1; end
using .P
isdefined(@__MODULE__, :+)
```

Julia returns false. *Proved* in [Partial.defined_sparse and defined_filled](./round3/src/Partial.antt). Extend the saved length image with those name operations. The actual `isdefinedglobal_row` returns true. Add just the export of Base.+ to the initial image and it returns false.

*Read* [LengthImage](../../definition/src/LengthImage.antt) 2598, 2608, 2658–60. Main uses Base, which supplies the value of + and exports only length **in this image**. The rc1 [SumImage](../../definition/src/SumImage.antt) 2221 records the export of +. [Globals](../../definition/src/Globals.antt) 73–87, 119–126 and 239–249 check partial neighbors on a miss. A successful offer can mask an omitted competitor. [export.jl](../../definition/tools/export.jl) 979–999 already collects collisions among providers present at export. This test adds P afterwards. Whether the exporter can miss this fact for the original, closed program is open.

*Proved* and *ran* two consequences in Partial and the [reproduction command](./round3/README.md#reproduce). In [partial.jl](./round3/partial.jl) an unknown destination causes a reimport to be ignored. In [hidden.jl](./round3/hidden.jl) a second exporter turns that unknown into a false agreement. Both operands are 1, so the client changes source. After a local definition Julia reads 2 and the image reads 1. Stopping on an unknown destination catches only the first case.

**First step.** Before relying on an extended image for lookup or import, run [Ask.needs](./round3/src/Ask.antt) or its lookup counterpart. Ask the provider to confirm the missing binding and export facts. Fill, retry or stop if it cannot confirm. In the three-line example and hidden reimport the list contains just Base.+ and becomes empty after the fill. *Proved* in Ask.enough under fixed uses, partial markers and absence bits. A loader that does this is missing. Close when all three runs agree or stop with reasons, or document and enforce that these images cannot take such extensions.

## A valid eight-byte type parameter turns into a TypeError at one extra wrapper

*Ran* [bits.jl](./round3/bits.jl) on Julia rc2. Start with 1. Apply `v = (v,)` 999 times, then put it in an immutable `Wrap{T}` with one field `x::T`. Julia accepts `Core.apply_type(Core.TypeEq, Wrap(v))` and `Base.type_parameter` of the resulting type is identical by `===` to the original parameter. It also accepts 998.

*Proved* in [Bits.accepts and rejects](./round3/src/Bits.antt). The definition’s `apply_type_row` accepts 998 and throws TypeError at 999 for every judge. The proof supplies the value and adds the wrapper declaration to the saved length image. It does not prove source translation. [One command](./round3/README.md#reproduce) checks both sides.

*Read* [Layout](../../definition/src/Layout.antt) 190–217 and [TypeRows](../../definition/src/TypeRows.antt) 307–316, 591–608. Running out in `is_bits_in` gives false. The wrapper sends this straight into the parameter test. The [flags reader](../../definition/src/Fields.antt) at 184 checks layout availability separately.

**First step.** Give the bits predicate an explicit exhausted result. Start with the type parameter caller. Close when both inputs work or the deep one stops with a reason, and greater resources preserve completed results. Raising 1000 moves the failure. Bits.short and enough cover every cutoff.

## Check whole imports for reuse across worlds

*Proved* in [Relink](./round3/src/Relink.antt). Compare the local bindings and compiled rows visited in two ordinary searches before an import. If unchanged, the import emits exactly the same events or stops for the same reason. This allows unrelated edits anywhere else. [Swap](./round3/src/Swap.antt) gives a test for concurrent decisions. Neither checks a loader’s cache or resolves module paths.

**First step.** Store those rows for named imports. Include ordered eligible edges and partial neighbors on misses. Compare hits against a fresh decision after every edit, starting with [both orders](./round3/swap.jl) and the added exporter above. Re-read a variable’s cell at use. A stale hit kills the implementation. If validation costs as much as searching on real images, keep the dependency test for incremental compilation.

## Preserve the selected type binder when saving provider order

*Ran* [order.jl](./round3/order.jl). Two providers each export `Tuple{T,T} where T`. Their types are identical by `===`, yet the outer variables differ. Julia chooses the later provider in both orders. *Proved* in [Cases.first_A and first_B](./round3/src/Cases.antt) for supplied terms. The rule takes the first. *Read* [export.jl](../../definition/tools/export.jl) 969–971, 998–999. The exporter sorts edges by module number.

*Guess.* Saving both clients together could lose information. **First step.** Compare each binder before and after loading. Check the order returned by the runtime, the saved order, and the winner separately. Close the image issue if another part of the image already preserves both answers. Otherwise preserve each client’s order independently of stable module numbers and check the direction of traversal.
