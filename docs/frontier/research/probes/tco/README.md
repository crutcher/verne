# Tail-call probes (RFC 13, #1635)

Julia 1.14.0-rc1, x86-64 Linux, 8 MiB main-thread stack (`ulimit -s` 8192), 2026-12-24. Each was run as

    tools/shell/probe.sh --mem 1G tools/shell/julia_probe.sh --startup-file=no -O1 FILE   (and -O2, -O3; and -O1 --compile=min)

| Probe | What it measures | Output |
|---|---|---|
| `depth.jl` | the deepest `n` without `StackOverflowError`, by shape (self, mutual, inside `try`, many arguments, dynamic dispatch, not tail), by doubling then bisection to 0.1% | `depth.out` |
| `frames.jl` | the frames `stacktrace()` and `catch_backtrace()` show at the bottom of a depth-10 tail recursion | `frames.out` |
| `ir.jl` | whether Julia's LLVM IR marks the recursive call `tail`, and whether the native code calls or jumps | `ir.out` |
| `lowered.jl` | `code_lowered` of a tail call, a default-filling `#self#` call, a call inside `try`, and two tail calls that are not adjacent (a slot, a join) | `lowered.out` |
| `inlined.jl` | that Julia already shows a frame the compiler removed: an inlined call, rebuilt from debug info and marked `inlined` | `inlined.out` |
| `catch.jl` | whether a `StackOverflowError` reaches a `catch`: a compiled `try` around a callee inferred `:nothrow` is removed | `catch.out` |

`depth.jl` calls each shape through `Base.inferencebarrier`, because a compiled `try` around a call inferred
`:nothrow` is removed (`catch.jl`), and the overflow would then end the probe.
