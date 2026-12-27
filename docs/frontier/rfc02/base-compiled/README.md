# Compiling Int64 methods from Base

This folder compiles 15 `Int64` methods of Julia's `Base`, such as `gcd`, `lcm` and the divisions, into a Rattle library for x86-64 Linux. A generator writes it from Julia 1.14.0-rc1's lowered code. For all inputs, AnTT proves that each public method ends as the compiled code says, assuming the export and native backend.

In [the API](src/lib.rt), which takes `u64` bits, `gcd`, `lcm`, `modulo`, `remainder`, `div`, `fld`, `cld` and `divrem` return a `Result`. Error 1 means `OverflowError` and 2 means `DivideError`. The other functions return words or booleans.

## Reproduce it

**The optional fresh export stops today.** It compares its first image with `../unknown-inputs/src/BaseImage.antt`, and the exporter's function `detours` has since moved from line 624 to 625, which is part of a name and a comment in the image. Those five lines are the only difference. The generator check uses the saved images, so it isn't touched.

Set `JULIA` to rc1 and start at the repository root. A fresh export needs `EVAL_WORK`, a scratch directory. Omit `CHECK=1` to regenerate the checked-in files.

```sh
b=docs/frontier/rfc02/base-compiled
nice -n 19 "$b/tools/export.sh"                 # optional fresh export
nice -n 19 env CHECK=1 bun "$b/tools/generate.ts"
nice -n 19 bazel build --jobs=2 "//$b:base_compiled" "//$b/bridge" \
    "//$b/bench:calls" "//$b/bench/edges:edges"
nice -n 19 "$JULIA" -O1 --startup-file=no --threads=1 \
    "$b/bench/edges/check.jl" "bazel-bin/$b/bench/edges/edges"
nice -n 19 bun "$b/bench/measure.ts"
```

The edge check compares words, tuple fields and exception kinds. The timing driver prints a warmup and five samples per case. Medians skip the warmup and include loop overhead, barriers and conversion to one word. The theorem does not cover these drivers.

## What the build proves

The exported call ends exactly in the decoded result. [Run](specs/Run.antt) compares two stopping times at their sum. This covers one thread taking quiet steps. Later method additions and effects seen during a call are not covered.

The generator reproduces the bodies of `inner`, `gcd` and `lcm`. It has handwritten rules for these and for rounding. `fld` needs sign masks and `cld` needs a conditional offset.

* [The loop rule](tools/binary.ts) recognizes one back edge. It tracks the odd operand and the common power of two. The sum decreases. The private `_gcd` becomes `inner`, with a nested-call theorem for nonzero inputs whose first is different from `typemin`. Public `gcd` also covers the three overflows and identifies the lazy messages in the source heap. The code returns a tag.
* `lcm` calls `gcd` and checks the product of magnitudes once. Its [rule](tools/product.ts) uses the earlier `BaseLcm.lcm_is` theorem and [arithmetic lemmas](specs/Products.antt). It covers the exception reference.
* For twelve more methods [the generator](tools/generate.ts) follows slots and SSA values. Sample runs collect methods and suggest step counts. The parity methods lower `rem(x, 2)` to `srem(x, 2)`, whose contract requires a nonzero divisor. Registrations supply result types and some branch points. Reduction checks the paths on symbolic inputs, including errors. New loops need invariants, and the selection and rounding rules are narrow.
* [The adapters](bridge/src/lib.rt) give five divisions the evaluator's `Outcome` contracts. A sixth relates `abs` to its magnitude helper. The evaluator itself does not depend on this crate.
