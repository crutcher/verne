# Claimed effects: what a verdict is

For #3920 (epic #3687). `@assume_effects`, `@inbounds` and `@propagate_inbounds` claim something that Julia's
compiler believes without a check. #3913 keeps each claim as a note beside the body. This page says what a
verdict on such a claim is, and what of it depends on the modes. Everything about Julia here was run on 1.14.0-rc2.

## A verdict

    Verdict = proved  (mark)
            | refuted (setting, call, needs)
            | open

- **One for each setting, not for each annotation.** `:foldable` claims five settings. `fieldoffset`'s claim of
  `:consistent` is false, and that says nothing about its `:noub`. An annotation is proved when all its settings are.
- **`proved` is a mark of #3912**: the effects proved of the body, and what the proof read (the methods with the code
  each call selects, the lookups that failed, the names). A claim is proved if the mark has what its setting needs
  ([below](#which-mark-proves-which-setting)) and was proved for every argument that the method's signature admits.
  A mark made for some argument types only (#3952) proves nothing about the others: `f(x) = x + 1` doesn't throw for
  an `Int64`, and `:nothrow` on it is false. The claim adds nothing to the proof and the proof doesn't change the note.
- **`refuted` holds the counterexample**: a call that ran and broke the setting, and the methods it needs beside
  Base's own. None: false in every world that has this body and what the call ran. Some: false in the worlds that
  have them.
- **`open`** is everything else, such as a body that ends in C or a proof that wasn't found. It is never read as false.

## A verdict belongs to a world

`ismutable` claims `:total`. Its body reads `t.name`, which is `getproperty(t, :name)`. In a world with Base's methods
alone a proof can pass; its mark says that it read the lookup of `getproperty` at a type. A program that defines
`getproperty(::Type{Mine}, ::Symbol)` changes that lookup's answer, and from then on the claim is false for `Mine`.
Both verdicts are right, each in its world. So:

- a proved claim is good at a world where everything that its mark read is unchanged, and open again elsewhere;
- a refuted claim with needs is refuted at a world that has them; elsewhere it is open, or proved;
- the two can't meet at one world. That is a statement to prove once both exist: a sound mark at `w` and a
  counterexample that runs at `w` contradict each other.

This isn't a corner: of 198 claims in rc2's `Base`, 68 are false, and 52 of them only once a program adds a
method. Checking `Base` once, before a program runs, would miss those 52.

## What a setting has to say

- `:consistent` is about equal arguments, `===`. For a mutable argument these are the same object, whose content
  may differ. `fieldoffset(T, i)` with `const i = big(1)`, changed in place to 2, answers for 1 in compiled code
  and for 2 when interpreted, and no method was added. A proof must take a mutable argument's content as something
  the body reads.
- `:nothrow` is about every argument that the signature admits, not about the ones that Base passes.
  `typeintersect(1.5, Int)` throws, and its claim says it doesn't.
- A claim on a part (`whole` is false in the note) is about that part, run from the states in which the body reaches it.
- `@inbounds` on a part claims that no `@boundscheck` that it drops would fail. It drops those in the part, those of a
  function that the part calls directly, if Julia inlines that call, and those further down only through
  `@propagate_inbounds`. Which calls are inlined is the compiler's choice, so the claim has to hold for every direct
  call. Its proof is that the check's failing branch is dead. `@boundscheck` and `@propagate_inbounds` claim nothing
  alone: they say where that obligation starts and that it is the caller's.

## Which mark proves which setting

| Setting | What proves it |
|---|---|
| `:nothrow` | the mark `Nothrow` |
| `:effect_free` | the mark `EffectFree`. It says more than Julia's setting: it also asks the binding for nothing but new cells. So a claim on a body with a `ccall` stays open; a missing mark never refutes one |
| `:noub`, `:noub_if_noinbounds`, `:notaskstate` | no mark: they are to hold of every run of Verne's, by one statement each (#3911) |
| `:inaccessiblememonly` | no mark yet. It doesn't hold of every run: a body that reads a global `Ref` breaks it, and `Footprint` is about writes only |
| `:consistent`, `:terminates_globally`, `:terminates_locally` | no mark yet (#3687, question 2) |
| `:consistent_overlay`, `:nortcall` | no mark: not looked at yet |

A setting without a mark is open. The layer starts with notes on a whole body; one on a part stays open until a part
is known as a range of statements.

## Modes

The mode stands in a run's or a proof's statement, and isn't part of a verdict. It decides what is done with each:

| Verdict | upstream | checked | checked, strict |
|---|---|---|---|
| proved | used | used | used |
| open | used, as Julia does | not used, and counted | the definition is refused |
| refuted | used, as Julia does | not used, and counted | the definition is refused |

In checked mode a claim that is open or refuted isn't used: the body runs as written, and the run's statement counts
the claim. Only the strict switch refuses the definition (question 4 of the decision on #3687, answered (a)). So no
answer of checked mode rests on a claim that isn't proved.

The switch may later become a map from a module, a source path or a method to a strictness, so that enforcement can
tighten one area at a time (#3945). Then the last two columns are what the map chooses between for each claim, and
more of them can be added, such as one that refuses only what is refuted. The verdicts don't change with it.

## Test data

[`tests/effects`](../../tests/effects/README.md) has the 198 claims with a state each and, for the 68 false ones, the
settings that fail and what a program must add. A verdict must never be `proved` for a setting listed under
`fails` with `alone`, and never at a world with the needed method for the others.
