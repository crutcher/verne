# What the correction in prevpow can fix

Take `Int64` inputs with `1 < a` and `1 ≤ x`. Start at statement 43
just after `floor(Integer, log(a,x))` supplies an `Int64` word `n`.
If `a` is a power of two, any word works. Otherwise assume `n` is
nonnegative and `a^max(0,n-1) ≤ x` in natural arithmetic.
Then the repair terminates with the greatest power of `a` at most `x`.
This is a top-level call, with one specialized frame, no return
continuation and quiet moves of thread zero. The other slots, saved
statement results and heap can vary. Both examples below show why the
nonbinary branch needs some information about the estimate.

Run `bash run.sh prev` from the [parent folder](../README.md). Both exports
and projects go into a fresh directory. See [the integer method](../integer/)
for the alternative with no premise on the estimate.

## What the statements mean

- `Prefix.reaches` follows a call from dispatch for `2 < a` and positive
  `x` through 51 moves to the call of `log`. The two statements 41 and
  42 that evaluate `log` and `floor` remain open for unknown inputs.
  Base 2 takes an earlier shortcut.
- `Edge` covers all earlier exits from dispatch. It proves the error type
  and offending value for `x ≤ 0`, then for `a ≤ 1` with positive `x`.
  With base 2 and positive `x` the answer is the greatest fitting power.
  The proof follows examples (2,0), (1,1) and (2,3) with
  [the same replay code](../next/src/Replay.antt) as nextpow.
- `Join.conditional` proves correctness from dispatch for `a > 2`
  and positive `x` given `Estimate`. This says that the real machine,
  starting at the call of log, reaches the same top-level call at
  statement 43 with both arguments intact and the estimate described
  above. `Join.sample` proves that premise for (3,8). The calls to
  `log` and `floor` give n = 1 in 15,484 moves. This number comes
  from reduction of the definition.
- `Start.every_word` classifies the loop at statement 90 for any Int64
  candidate p. It terminates. Its result is the greatest power at most
  x if and only if p is itself a power at most x. `Nonpositive` checks
  both exits for nonpositive p. For positive p the distance to the sign
  bit decreases on each turn. If a later candidate is a power then the
  earlier one is too, by cancellation of the last exact multiplication.
- `Gate.continuation` is the result in the first paragraph.
  `Binary.arithmetic` proves the power-of-two branch. Write `a = 2^b`.
  The code divides the position of the top bit of `x` by `b`, rounds
  down and shifts one to the corresponding multiple of `b`.
- `Machine.dispatched` checks which body the definition calls on two
  `Int64` words. `Machine.head` sets statement 90 and the current power.
  The equalities in this module follow the lowered calls through the
  overflow flag and the two comparisons.
- `Powers.correct` starts with any power `a^k ≤ x`. `Largest` quantifies over all
  natural exponents. A successful multiplication is exact and raises
  the power. At exponent 63 even base 2 exceeds the positive range.
  `Powers.overshot` covers every positive representable `p > x`. The
  first iteration returns that very `p`.
- `Seed.correct_seed` starts at statement 83. The hypothesis forces
  `n ≤ 63`. For each of the 64 cases, a row checks by reduction how
  many moves reach statement 90 and which product the code computes.
  The base and threshold remain symbolic. The counts and products
  follow the bit pattern of `max(0,n-1)`. Multiplication modulo `2^64`
  gives the exact power because the final answer fits.
- `Examples` starts at statement 43. Supplying
  `n=3` for `a=3, x=8` produces 9. Supplying `n=65` for `a=6, x=3`
  wraps the initial power to 0 and returns 0. The theorems supply these
  estimates directly. They say nothing about whether Julia's logarithm
  ever produces them.
- `Contrast` runs complete calls from dispatch. With base 8 and
  `x=typemax(Int64)`, rc2's method returns `-2^63` (the word `2^63`).
  The repaired one returns `8^20` via its power-of-two shortcut. With
  base 3 and `x=8`, the repair takes the correction loop and returns 3.

## Which Julia

The repaired source is `base/intfuncs.jl:859` at
`f749cbccfe3913bcc24a7c57be4dc5479af019fb`. The history of these lines
includes three changes for this repair. Commit `f3d73bff28` starts one
power lower and checks each correction, `22281690fa` adds the binary
shortcut and `83020adbe6` marks the loop as terminating locally. The
proof uses the later combined text. The old method is the exact
text from line 694 of the same file at rc2,
`ca0c5c992f978e223b91217c95ee1c758f5b1eba`. The driver loads that text
as `rc2.jl` into a separate process of the repaired host. Thus the old
method uses the host's supporting methods. This comparison isolates the
change to `prevpow`. The SHA-256 digests of both images and each method alone are in
`src/Contrast.antt` and checked by `run.sh`.

The driver changes only the version test in a scratch copy of the
exporter. Hardware FMA can make the export miss the software path taken
by the definition. Extra calls collect that path. The script rejects
omitted or handed-over calls. It reuses the definitions of moves, saved
frames and branch tests in `unknown-inputs`, changing their imports to
refer to this image. The conclusions concern the exported Julia code in
the written definition. The exporter and host are outside the proof.
