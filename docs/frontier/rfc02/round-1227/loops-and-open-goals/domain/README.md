# When the internal gcd helper ends

From the root of this checkout, run

```sh
nice -n 19 taskset -c 23 bun docs/frontier/rfc02/round-1227/loops-and-open-goals/domain/check.ts
```

Use one available CPU in place of 23 if needed. Set `EVAL_WORK` to an existing scratch directory. The driver uses Bun, the local Rattle checkout, AnTT 3237c149 and Julia 1.14.0-rc1 and rc2. See [check.ts](check.ts) for the local paths. It runs one checker worker, with the ordinary cache, a 4 GiB limit and 110 seconds. Then it runs the Julia comparisons one at a time.

## Read the theorem

Start with `predict`, `After` and `agrees` in [Domain.antt](Domain.antt). Inputs are natural numbers below 2⁶⁴ encoding the bits of signed words. M encodes the most negative value, H the most positive and U minus one. The definition runs the fixed exported image, function 117, on one thread with quiet moves. Export and lowering are trusted.

* If the predictor gives a value, a direct call ends with that value. Inside another call, the program has exactly the endings of the caller resumed with that value. The caller can still throw or run forever.
* If it gives none, no ending is possible, even with a caller. This differs from `plain`, where none only means the loop exhausted its budget.

The driver prints a scratch project directory. Look in `src/LiveInner.antt` there. The driver reuses the path proof from `unknown-inputs/src/BaseInner.antt` under [Live.antt](Live.antt), with `BaseCalls.launch` for both kinds of call. It imports the original loop, loop state and entry calculation. The new implication starts from exhaustion. At a successful leaf this premise is contradictory, so the replay needs no ending proof there. The positive cases still require the original `tracks` and `computed` proofs. `RunExact.antt` is a copy of `base-compiled/specs/Run.antt`. The checker log is `check.log`.

## Read the comparison

[The prediction](FALSIFIERS.md) concerns the internal helper. [probe.jl](probe.jl) takes its body from each trusted Julia installation. It asks for optimized typed code for tuple `foreach` by type only. Those lines describe the optimizer and are observations. The unmarked control is a fresh definition in Main. The proof does not cover Julia's optimizer, tuple iteration, or an rc2 image.

The test executes a separate, bounded copy of the loop without the annotation. It checks results against wider remainder arithmetic and the predicted exceptional cases. A repeated triple of left word, right word and shift is a fixed point because the remaining loop inputs never change. A mismatch or exhausted budget fails the command. The counts show fixed points and negative returns. The test does not call the original helper on inputs that might hang.
