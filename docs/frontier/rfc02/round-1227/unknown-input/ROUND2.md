# Save the question after the step

*Proved.* **The unchanged step runs `Base.checked_abs` on an unknown
`Int64`.** For all 2⁶⁴ bit patterns, one move of my engine reproduces
the entire state after a budget of 75 quiet moves. Finished states
stand still (*read*, `Step.antt:300–304`).

*Proved.* Exactly one input distinguishes its ending from `Base.abs`
in the same image. Ordinary `abs` returns −2⁶³ unchanged. Checked
absolute value throws `OverflowError` (`Real.replay`, `Impact.difference`,
`iff_normal`, `on_normal` under `docs/frontier/rfc02/round-1227/unknown-input/round2/src`).

*Ran.* From the root run `docs/frontier/rfc02/round-1227/unknown-input/round2/run.sh --with-flip`.
A delegated call, a declined answer or even one stale slot would
fail the run. This branch lacks the definition. I used its 438-row
snapshot from local commit `5ba6e0f9f`. Exporting both functions at
the minimum on Julia 1.14.0-rc1 gave 123 methods, eight builtins and
three intrinsics. All 16 native trials matched on return bits and type
or exception type. The all-input proofs concern the exported image.

*Ran.* The command took 67 seconds here. Printing can use the cache.
The final `antt check --no-cache` took 20.47 seconds, checked all
108 dependency modules and admitted 1,869 local declarations without
holes, with native naturals, characters and strings enabled.

## One substitution lemma

*Proved.* Let the real step write a Boolean into the frame. Save that
cell as a function of the input. Continue twice with just its payload
set to 1 or 0. Replay selects the matching arm. It declines unless
the cell holds bits with one of those payloads.

Writing back what you just read restores the **whole** state. Apply any
continuation to that equality, even one that allocates and throws.
`Save.restore`, `fork_ok` and `correct` use no facts about individual
primitives. `Discover.learn_ok` also accounts for every move.

*Proved.* Run zero and −2⁶³ side by side. Look for different Booleans
at matching positions in the entry frame. `Export.discovered` finds
statements 3 and 8 after moves 7 and 26. *Read.* The first feeds
`ifelse`, the second checks whether the magnitude is still negative
(rc1 `base/checked.jl:94–99`). Watching branches misses the first.

*Ran.* **−37 told me about paths it cannot take.** Feed it separately
to every test and leaf. At −37, `x < 0` is true and `−x < 0` is false.
I let the packer guess between `x` and wrapping `−x` for tests and
returns, or copy a fixed ending. AnTT prints a 577-byte file,
`Saved.antt`. It plays without a method table.

*Proved.* `Real.generated` checks that the packer produced the file.
`Real.extract` checks by reduction that expanding it gives the original
tree with the input still unknown. All three tests and four leaves
count, even an unreachable arm. `Real.always` rules out a decline.

## What another engine owes

*Proved.* The exception holds a reference. Its object needs a heap.
Use both closed runs as templates. Keep the exceptional one as is.
Otherwise patch two slots, three statement results and the ending in
the zero state. `Whole.whole` checks this hand-written patch.
`Engine.exact` checks the complete state with the saved ending
installed. I did not benchmark speed.

*Proved.* That state equality suffices for `Shortcut.antt` to make
a `Meaning.Engine`. Only a quiet first move on thread zero takes
the shortcut. For any host in the one-thread model, this engine
ends in one move. **Every engine** for this start and judge ends
within 75 of its own moves. All agree on return versus throw and
exception type name, with no host exchanges. The host cannot see
integer bits. See `Engine.answer`, `any_engine` and `by_75`, reusing
`Driven.agree` and `finishes`.

*Read.* Division can branch before writing a cell
(`src/Intrinsics.antt:89–92`). *Guess.* Next expose that one guard.
First fix the exporter comparison in `PROPOSALS.md`. Two calls can
undo each other's writes.
