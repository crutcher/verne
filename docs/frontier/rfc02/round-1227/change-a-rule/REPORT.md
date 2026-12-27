# Check the operator. The primitive also builds structs.

**Proved.** Of 60 exported Julia programs, **12** diverged when
three integer primitives threw on overflow. Checking only ordinary
operators left **one**. AnTT checked all 120 comparisons. For 13 it
proved the first different move. For the other 107 it proved agreement
at every move ([claims generated per image](./certify.ts#L39)).

**Ran.** Six constructor examples lost all their output. Three already
ended with exceptions. A test of success versus failure would miss those
three. The first different move showed exactly which subtraction to keep
wrapping. The old trace even predicted where the next failure would be.

## Where to put the check

**Read.** Julia considers checked arithmetic in its rc1 manual
(`doc/src/manual/faq.md:677–685`). The same primitives implement
`+`, `-`, `*` and their intentionally wrapping cousins `+%`, `-%`, `*%`
(`base/int.jl:87–94`, `base/docs/basedocs.jl:3399–3407`).
[Change](./src/Change.antt#L21) (lines 21–128) throws a catchable
`OverflowError` on binary overflow in matching fixed-width integers,
**after** promotion. The narrower rule requires a direct call from the
matching Base operator. Both leave unary negation, shifts and conversions
alone. The message is fixed.

**Guess before running.** I started with signed versus unsigned. Seeing
the shared primitives shifted the question to where to check. I expected
hashing to separate the rules. Identical splits would have killed the idea.

**Proved.** A split is the first unequal state, counting moves from one.
Only the last row also splits under operator checking. The [full draw](./results/images.tsv)
includes unchanged cases. **Ran.** The last column records what followed.

| Site | Image and first different move | Original image after the split |
|---|---|---|
| Default constructors | C037 1123, C043 1118, C079 928, C112 864, C167 1174, C182 859 | Uncaught overflow before first output |
| Hash mixing | D0318 121 | Caught, then missing method |
| Printing floats | D0288 13380, D0302 2455, D0442 25101, D0462 8438 | Caught, then missing method |
| Reducing two bytes | D0610 5318 | Caught, then missing method |

**Ran.** Five instructions account for [all 36 overflows](./results/losses.tsv)
on the old paths. Two constructor instructions account for 22, explicit
wraps for 13 and ordinary addition for one. All four float cases split
in the wrapper's display code. **Read.** Two calls to the lowerer use
`sub_int(UInt(0), UInt(1))` directly (`base/essentials.jl:1430–1431,1498–1499`).
Exempting explicit wrapping operators alone leaves those calls exposed.

**Proved.** In [C167](./cases/C167.antt), exempt just instruction 190
of `_defaultctors`. The split moves from 1174 to 3242. The runs agree
through 3241, then instruction 427 throws.

**Ran.** In D0610, `sum(Int8[100,28])` prints 128. Then `reduce(+,…)`
adds the same numbers as Int8. The old answer is −128. The new run stops
eleven moves after the split, as do five others. **Read.** The wrapper
catches errors and tries to print them
(`docs/frontier/rfc02/yardstick/wrapped.jl:3–4,10–17`).

**Ran.** I added two separate calls to exercise error display. In the
[fresh image](./results/covered.tsv) all six reproduced their old
endings, counts and bytes. The first splits matched. Each changed run
printed an overflow and returned. D0318 also reported an undefined `a`.
The overflow prevented `a = hash(10)`. The original stops still give no
verdict on final output.

## What the definition buys

**Guess.** A patched Julia could log the same sites while continuing to
wrap. Running it with checks enabled could show the same symptoms.

**Proved.** [Prefix](./src/Prefix.antt) works for any answering host
on thread zero. If the old run selects no overflow through move N, the
full states and host exchanges agree through N. A different ending tag
or caught count on the next move certifies a split.
[Quick](./src/Quick.antt) extends a clean, finished run with a
counting host to every later move. For 48 images a single check per
image covers **every filter** on the detected overflows.

**Ran.** The draw has a blind spot. All 35 unsigned overflows were outside
ordinary operators. A signed-only filter picks the same first moves as
the operator rule. **Proved.** [Two controls](./cases/Extra.antt)
separate them. The operator rule preserves signed `*%` but throws on
`Int8(-1) + UInt8(1)`. The signed filter throws on the wrap and returns
zero on the mixed sum. **Read.** Promotion converts −1 to 255 first
(`base/int.jl:821–822,1096–1104`).

**Proved.** In the same controls, sum keeps 128 and reduce goes from −128
to an uncaught overflow. Another control splits at move 10, catches the
exception and returns 42 on both sides without a host request.

**Ran.** In rc1 and rc2 (`bun docs/frontier/rfc02/round-1227/change-a-rule/observe.ts`),
`Base.Experimental.@make_all_arithmetic_checked` agrees on the reductions.
It makes `typemax(Int64) * Int64(2)` throw. With Int128 it still returns
−2. Explicit `checked_mul` throws. **Read.** A more specific method
survives (`base/experimental.jl:505–513`, `base/int.jl:1086–1087`).
**Proved.** Our operator rule splits at move 20 and throws on that control.

**Guess.** Use this for proposal review. Ask for the first different move,
the next site an exemption would expose and a control that separates rival
rules. Teach the exporter to include new exception paths automatically.

## How to repeat it

**Ran.** I used `run.ts` in batches, then `repeat.ts --compare`. Repeat both
with `nice -n 19 taskset -c 8,13 bun docs/frontier/rfc02/round-1227/change-a-rule/repeat.ts`.
[Commands and limits](./README.md) cover proofs and fresh
exports. I took the 60 lowest SHA-256 digests of `overflow/` plus name
among 716 prior matches. All reproduced their saved endings, both streams
and counts, 2,952,609 moves total. Four used x86-64 replacements. This
sample cannot estimate package breakage. **Read.** [Wrapping can change
results]. The proofs concern these image rules.
They do not establish that the rules capture all Julia arithmetic. Neither
the exporter nor the fast evaluator is proved
(`docs/frontier/rfc02/evaluator/README.md:7,164`).
