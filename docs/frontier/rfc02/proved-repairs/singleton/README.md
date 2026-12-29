# A fallback step for empty and singleton slices

The [slice proofs](../slice/) show a remaining fault in the StepRange method
at `base/range.jl:1195` in Julia `f749cbccfe3913bcc24a7c57be4dc5479af019fb`.
A singleton with step `typemin(Int64)` sliced by `1:2:1` passes the new
overflow guard but fails construction because its step product wraps to
zero. The same thing happens with the empty selector `1:2:0`.
Even a nonzero wrapped product can give an empty result the wrong sign
for its start. At `typemin(Int64)` a positive step would ask
`_empty_stop` for a stop one below the minimum. At `typemax(Int64)`
a negative step would ask for a stop one above the maximum.

[fix.patch](fix.patch) applies only when both inputs are
`StepRange{Int64,Int64}`. After the guard and multiplication it replaces
a zero step or a step that would make `_empty_stop` fail on an empty
selector. The fallback is −1 for a negative start and +1 otherwise.
Every successful call in this case already needed a nonzero step and,
if empty, a representable stop. The patch leaves those steps alone.
It also covers endpoint failures with a product that fits in Int64.

## Checked results

[Singleton.classify](src/Total.antt) follows the patched method from
dispatch on a singleton receiver and **any** selector, both
`StepRange{Int64,Int64}`. The steps must be nonzero. The proof uses the
stored endpoints u and v of the selector.

| Selector | Result |
|---|---|
| Empty | Empty range with the adjusted step below |
| Nonempty with u = v = 1 | Singleton with the original value |
| All other cases | BoundsError containing the receiver and the one-tuple of the selector |

The bounds error precedes any step error. The proof includes the
exception values and leaves their printed representation open.

[Singleton.fixed_all](src/Patch.antt) covers every Int64 y and pair of
nonzero Int64 steps in `(y:a:y)[1:b:1]`. It proves, including the bounds check,
that the proposed method returns a `StepRange{Int64,Int64}` with both
endpoints y. The returned step is the wrapped product if nonzero.
For a zero product it is −1 when y is negative and +1 otherwise.
The statement uses the natural number encoding of each
64-bit word. The proof follows the exported method through both type
tests, the choice of step, and the range constructor.
The [original and prior theorems](../slice/src/Singleton.antt) check
against this same extended image.

[Singleton.empty_all and still_empty](src/Empty.antt) cover the entire
public method on `(y:a:y)[s]` when s is empty. Write u, b and v for its
first value, nonzero step and stored last value. No bound on u or v
beyond Int64 is needed. The bounds check permits even u outside the
receiver. Julia still computes a first value x = y + (u−1)a, with
wrapping arithmetic. Start with d equal to the wrapped step product ab.
If d is zero or its direction leaves no room for the stop at x, use the
fallback. The result has first value x, step d after this adjustment,
and last value x−1 for a positive step or x+1 for a negative one.
It is empty.

[Fixed](src/Fixed.antt) proves the exact empty range returned for eight
concrete cases. Let `m = typemin(Int64)` and `M = typemax(Int64)`.

| Receiver | Selector | Result |
| --- | --- | --- |
| `1:m:1` | `1:2:0` or `1:-2:2` | `1:1:0` |
| `1:2^62:1` | `1:4:0` or `1:-4:2` | `1:1:0` |
| `m:2:m` | `1:m:2` | `m:-1:(m+1)` |
| `M:-2:M` | `1:m:2` | `M:1:(M-1)` |
| `m:M:m` | `1:-2:2` | `m:-1:(m+1)` |
| `M:M:M` | `1:2:0` | `M:1:(M-1)` |

In the last two rows the products wrap to +2 and −2 respectively.
`Fixed.current_lower` and `current_upper` prove that the unpatched
method raises `OverflowError`. Its predecessor returns empty ranges
with widened steps in native tests. `Fixed.two` also checks that the
proposed method still raises `OverflowError` for the two-element
selection `(m:M:M)[1:2:3]`.

[Stop.actual](src/Stop.antt) classifies the exported `_empty_stop`
at `base/range.jl:1106` for **every Int64 start and step**. It throws
exactly for a positive step at the minimum or a nonpositive step at
the maximum. Otherwise it returns the start minus one or plus one,
respectively. For an empty selector, `Stop.agrees` relates the arithmetic
in the patch to `Stop.fixed`. The latter preserves every successful
nonzero step. `Stop.nonzero`, `usable` and `empty_result` show that the
chosen step is nonzero, that `_empty_stop` returns the expected stop,
and that the resulting endpoints and step describe an empty range.

## Limits

The public method proofs start from constructed ranges. The general
claims require a singleton receiver. They include out-of-bounds selections.
The two-element overflow is one concrete example.
There is no claim for mixed types. The fallback cannot
recover an unrepresentable widened step in Int64.

The native tests show why the selector type matters. With
`r = 1:typemin(Int64):1`, try `s = Base.StepRangeLen(1, 2, 1)`.
It prints like `1:2:1`, contains just 1 and passes the bounds check.
The previous state of the repair returns a singleton. Both the current method and
the patch throw `ArgumentError("step cannot be zero")`. A general fix
would also need to distinguish repeated indices. For example,
`Base.StepRangeLen(1, 0, 2)` selects index 1 twice.

## Replay

Use the environment described in [slice](../slice/#replay). Run

```sh
CHECK_CACHE=--no-cache ./run.sh
```

An empty `CHECK_CACHE` permits warm checks. [run.sh](run.sh) applies
the patch to a scratch copy of the pinned file in a new directory under
`$EVAL_WORK/singleton`. [inspect.jl](inspect.jl) loads the patched method
at lines 1195–1227 into a separate module on the pinned Julia runtime.
Its helpers come from that runtime. It exports the method alongside
the current method and its predecessor from
`6acab23bbf5f354eb7fcb8d50fc973cece02105c` using the
[companion setup](../slice/inspect.jl). It checks primitive coverage and
compares native results on 196 step pairs, seven receiver starts and
both empty and singleton selectors. It also checks 8,232 empty slices
with varying first indices and 336 invalid selections. The driver verifies the
[SHA-256 values](hashes) for the three source files, seven statement
sequences and complete image.

The driver appends [Patch.antt](src/Patch.antt), [Empty.antt](src/Empty.antt)
and [Total.antt](src/Total.antt)
to a scratch copy of
[Singleton.antt](../slice/src/Singleton.antt) to reuse private proof
steps. AnTT checks [RFC 02](../../definition/) over the exported image.
The link from a Julia build to that image, the native extensions and
the agreement of the RFC definition with Julia remain trust boundaries.
