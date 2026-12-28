# Before opening the examples

Test complete short sessions with subscripts or array construction.
Take Base documentation programs in the corrected yardstick. Require
research right and head refused in main-pace/tables/cross.tsv, and
refused in head-plain.tsv as well. Remove the ten program IDs from
round three. Use the literal byte "[" anywhere in the input as the
screen, so even comprehensions, indexing and false positives count.
Require two or more input prompts, separated as in yardstick/lower.jl.
If fewer than twenty qualify, fill from the same pool without the
bracket requirement, still requiring two prompts. If necessary fill
from the remaining one-prompt programs, brackets first.

Take the twenty shortest qualifying runs by the recorded move count
in docs/frontier/rfc02/yardstick/table-repaired.tsv, then ID as a tie
breaker. Missing move counts sort last. This deliberately spends the
proof budget on small whole programs with a chance of shared state.
Do not inspect content to break ties. No replacements for failures.
This is a test of the short end, not an estimate for all programs.

## What counts

The observation is the yardstick session, including every displayed
prompt, stdout in order, continuation after caught errors and final
termination. Check the complete original exported image against
the evaluator on generated Julia text. Require the archived binary to
refuse the original plain file and to run the replacement, yielding
the session bytes. No transcript copied from a reference answer or
disguised as print statements counts. Keep actual computations in
the replacement. Distinguish checks for closed programs from claims
about changed inputs or callers. Count each session just once.

I expect at least ten programs with brackets and several with multiple
uses of one value. Zero computational replacements, an unverified
intermediate prompt, or success dependent on skipping a write kills
the corresponding claim. I expect the cost of proving the display
itself to dominate on the definition side. A proof of only the last
return value does not qualify.

## Session replay and compilation

The draw gave 20 sessions with brackets. Some compare identity, one
swaps a stored value, one breaks in a loop, and one uses dynamic scope.
Try the archived corrected images with their three definition repairs.
Expect the shortest and longest to complete with only acknowledged
stdout writes and a normal return of nothing. A nonwrite request,
stderr, a different end, inability to unfold a thunk, or exceeding the
per-proof limit defeats this check. Use the full display, not the
separate println(repr(...)) benchmark or the silent file.

Try generating scalar code from the parsed prompts without reading
answers. Expect many operations on short tuples to work in the old
binary. First run every original, then every translation. Any original
that does not refuse or any different byte on the same session is a
miss. The emitted computation must also survive an independent proof
on the exact CLI spec for the frozen binary revision. Separate this
closed check from any experiment that reopens the inputs.

## From syntax to a proposal

The longest and shortest archived runs reached normal output in a
small check. Try a single proposal pass with no example IDs and no
answer files. Use fresh integer identities and tuple payloads. Unroll
tiny finite comparisons, retain integer arithmetic and lift a scoped
variable into a parameter. Expect at least twelve files to pass the
binary test. Tuple equality on NaNs, a narrow integer overflow,
indexing at a cursor after break and printing missing may fail.
If matching requires putting the session answer in the emitter, mark
the case failed. A fast answer is not a certificate.

## Five refusals

The first pass reached fifteen. All five misses call isequal. Probe
the actual integer pair, signed zeros, missing and NaN. Try equality
plus identity on numeric literals with care around signed zero.
I expect the archived binary to refuse isequal even on two Int64s.
A failure to preserve the NaN and signed-zero distinctions rejects
that rewrite for a session. The equality rule is only a proposal.

## Whole proof

All twenty now agree in the binary test. Ask AnTT for one common
stdout witness per session and a pair of equalities. A stop, a
missing prompt, stderr, an unacknowledged write, a nonzero exit or
inability to recheck from the actual text is a failure. Expect at
least fifteen. Watch the longest search, nontrivial loop and floating
comparison files for proof limits.

## The user only runs Verne

The first set of proofs passed. Remove the proposed output even as
a witness. Check success of the original and direct equality with
the CLI, before running any proposed program. Try one session first,
then all twenty. Expect no change in coverage. A proof that requires
executing the generated file first, reading the oracle, or accepting
equality of two failures defeats this version. Keep reference grading
separate. The archive bundles metadata with the images. Use only the
entry from the singleton list of successful calls.

## Unseen sessions

Freeze the emitter after the main twenty. Try it unchanged on all 53
remaining multi-prompt bracket sessions in the same screen, before
opening their inputs. Count separately. I expect at least two more
passes, perhaps none if the main sample only taught us a vocabulary.
Reject a candidate before execution if any input is unsupported,
the original didn't refuse, AnTT cannot check it within the limit,
or any displayed byte is wrong. No filling gaps with other sessions.
When no text is emitted, group by first reported reason. A held-out
score near zero would argue for sharing the validator and changing
the source of proposals.

## Open the original literals

The 53 unseen inputs yielded zero files. Try the sample case needing
both identity and equality, D0534, for all four input words. Overwrite
the four literal cells in the exported image, check that the original
words give the original state back and inspect the first Boolean
values that depend on those cells. Expect two equalities. A constant
result on different arrays, a missing method, an input assumption
stronger than word bounds, or having to skip display would defeat this
version. Try the published step on a pair of states, pinning only pure
Boolean results while recording questions. Only a theorem about the
actual drive from boot can justify the guesses.

## Cross-check the two ways to run a D program

I expect the display variant to have the same rc1 output as the
whole session on this draw. D0799 and D0844 outside it should differ.
Check both archived original files as well as every replacement. Run
the second, parameterized file with the sample, a mismatched first
word, a mismatched second word, and signed extrema. Expect three
Boolean lines, with only the first sensitive to inputs. A differing
byte or an accepted original defeats the relevant test.

## Remove the length assumption at the primitive, not the caller

Try to prove a statement about the real runtime memcmp for every
length, including zero. Expect head layout, word bounds, equal lengths
and cell contents to suffice, even for aliases. Demand unchanged
machine state as well as equivalence to pairwise equality. A necessary
non-alias premise, a bound on the number of elements beyond what the
size argument can represent, or a theorem stopping at packed numbers
kills that claim. This won't extend the session's two literal lengths.

## One unchanged file for every length

The runtime theorem checks. Try Verne's own comparison on two
tuple payloads. Bind two whole pairs on entry (fresh identities
and their data). Keep the same file at every length. If dispatch
needs a concrete length, accept only a builtin-level result. Try
the empty tuple, repeated words, a difference in the last position
and negative words as well as D0534. A differing bit or an argument
that needs to be split into one global per element kills this goal.
Only the two-word case claims a full source session from the start.

## Start just after the two allocations

One unchanged target file now works for every equal length at the
foreign call. Try a stronger claim. Open the session at the prompt
boundary after the two allocations and allow any two lengths there.
Expect Base's length check to skip the foreign call for different
lengths. Require all three displays and the end in both cases. Any
unproved address or size check, a missing method for a branch, or a
fixed-length cut hidden in the suffix defeats this. Keep distinct
what is proved from entry and what needs preloaded vectors.

## A new input without a new body

Try taking two lists of words on the command line. Prefix the fixed
body by two bindings and use the previous theorem in a receipt for
the entire CLI file, including parsing the decimal words. Expect a
single body for both unequal lengths and the signed extremes. Require
that the exact candidate file checks before execution. The shell
parsing the argument list is outside the theorem. Test a list with
zero elements, a differing length and the most negative word.

## Rule out swapped inputs in a receipt

An independent reader pointed out that exchanging the two input
vectors leaves all three observations unchanged. Require equality
of the actual parsed two-statement prefix's final process to the
intended entry process and require the exact body after the prefix.
Expect this to check by reduction, including empty and extreme inputs.
A mismatch would leave only observational installation, not a proof
of the input bindings.

## Fresh verification

Expect all five groups and the extra file with three installations
to check again using --no-cache. Any rejected declaration, hole, stale
candidate, budget overrun, accepted original or differing observation
would remove the affected result. Use one worker. Recheck the two
modes on the original draw and the first blockers on the extra 53.
