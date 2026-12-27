# How much of a calculation must the next lab reproduce?

*Ran.* Asking Julia for one extra diagnostic turned **no into yes**.

*Guess.* Let a scientist publish a decision with the **fewest rounding choices needed to preserve that answer**. Give the next lab a proof that the rest can vary. Start with one input and one Boolean. In this example preserving yes requires two choices. Preserving no requires one.

*Read.* Julia's manual recommends saving the project environment to reproduce dependencies (rc1 `doc/src/manual/code-loading.md:34–41`). Verne's [design](../../../../design/fidelity.md#L267) maps how one binary rounded using samples (lines 267–276). Local fixes for unstable comparisons have precedent. [Stabilizing Floating-Point Programs Using Provenance Analysis](https://doi.org/10.1007/978-3-319-52234-0_13), p. 229, describes an approximate analysis. Here the minimum is exact within the model.

## A diagnostic changes a sign test

*Ran.* I chose a quadratic near a zero. In [decision.jl](./decision.jl#L2), `x=0.1`, `a=3.0`, `b=(0.1+0.2)/3`, `c=-(0.1*0.4)`. On Julia 1.14.0-rc2 here, `evalpoly(x,(c,b,a)) > 0` returned false. Returning the same test alongside `x*a` gave **true**. With `-C x86-64` both callers returned false on rc1 and rc2.

*Read.* Julia evaluates `x*(x*a+b)+c` with two calls to `muladd`. Each can round the product separately (S) or fuse and round once (F). Julia permits further combinations with surrounding operations (rc1 `base/math.jl:75–98,1266–73`).

*Ran.* The native rc2 instruction listing showed FF alone and SF with the product. Explicit arithmetic gave these residuals, rounded for display, inner choice first.

| SS | SF | FS | FF |
|---|---|---|---|
| 0 | +2.22e−18 | 0 | −3.33e−18 |

*Proved.* [Trial.antt](./src/Trial.antt#L36) checks both callers' full decision trees in an rc1 image. Only SF says yes. Testing both uniform policies misses it. So would fixing one policy per statement in this image. Both choices arise at statement 23 of the same loop.

*Proved.* [Pins.antt](./src/Pins.antt#L32) checks all nine ways to fix or leave open the two choices. Each fixed call counts once. [Trial](./src/Trial.antt#L52) also checks the two edits shown here for both callers.

| Preserve | Minimum | Expression before testing the sign |
|---|---|---|
| No | **One**. Require F inside or S outside | `muladd(x,fma(x,a,b),c)` |
| Yes | **Two**. Require S inside and F outside | `fma(x,x*a+b,c)` |

*Ran.* Both edits kept their intended answers on all three profiles. Whether zero is a sensible threshold remains open.

## Two existing tests depend on the same operation

*Read.* Julia's tests switch between exact and approximate equality depending on hardware (rc1 `test/math.jl:656–675`). I took the exact Float64 comparisons of `sinpi(1.0/6.0)` and `cospi(1.0/3.0)` with 0.5. *Ran.* Both were false under `-C x86-64` and true on native rc2.

*Proved.* [Math.antt](./src/Math.antt#L17) finds nine choices in each. At the first eight the **whole successor states coincide**. [Merge.antt](./src/Merge.antt#L11) justifies checking one continuation. For both tests the ninth choice is statement 35 of `_sinpi_kernel`. F passes and S fails, covering 2⁹ = 512 combinations per test. *Read.* This is the outermost of three calls on line 794 of rc1 `base/special/trig.jl`. Cosine takes the sine path at lines 977–984.

*Proved.* [Fork.antt](./src/Fork.antt#L39) follows thread zero with no external input. It offers the [fused operation](../../definition/src/Floats.antt#L151) at direct Float64 `muladd_float` calls. Ordinary edges recover the definition's ending for every start and budget. Four hand tests can cover four formulas. Replaying every move also checks where choices arise inside library calls and when two histories can share the rest of a run. The proofs cover this local rule on exported images. Export correctness and actual compiler choices remain outside them.

## First build and a reason to stop

*Guess.* Take a test, target answer and move limit. Use [Inspect](./src/Inspect.antt) to suggest equal steps. Generate the [Math](./src/Math.antt) proof for an equal prefix and enumerate up to two remaining choices. Show the conflicting runs and minimum restrictions. Say “unknown” on any unhandled path. Recheck the edited call. Allow 150–250 lines of TypeScript by comparison with the 210-line [single-run proof driver](../../evaluator/prove.ts).

*Guess.* Give it one day. Freeze ten further Float64 tests outside these kernels before running. Drop it if fewer than five get checked answers, none isolates a choice a maintainer would change, or a Julia run differing only in modeled choices escapes the predicted set. I would drop the rulebook's thirty-entry handoff and the inventory of every compiler mark ([goals], lines 8–9) for this trial. Neither tells a user which freedom changed the answer.

*Ran.* From the root, `nice -n 19 bun docs/frontier/rfc02/round-1227/rounding-choices/check.ts` ran all three profiles, exported both rc1 images and checked 48 declarations with no holes or cache reuse. [Setup and limits](./README.md).
