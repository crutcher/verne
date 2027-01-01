# xir: the compiler stage's IR

The IR of Verne's compiler stage (RFC 13, epic #1690, design A): a parallel IR that starts as
[`ir`](../ir)'s `CodeInfo` and grows statement kinds of its own. `XStmt::Julia(s)` holds every
statement lowering makes, as it is; a kind of the stage's own (the first, `tail_call`, #1696) is a
constructor of `XStmt` only, so `ir`, lowering and `ir_parity` never see one, and lowering stays a
faithful port of Julia's by type. `embed` brings lowering's `CodeInfo` in, and `erase` takes code back
to `CodeInfo`, keeping each statement's Julia meaning: the pair Julia's `inflate_ir` and
`replace_code_newstyle!` are for `IRCode` (`Compiler/src/ssair/legacy.jl`). It sits below
[`eval`](../eval), whose roots run `XCode` directly. The passes that rewrite or mark it, which
need eval, live in a crate above, [`passes`](../passes) (#1695). The design note is on #1691.

**Use it when** you hold code between lowering and an evaluator: a pass's input or output, or a
method body that an evaluator runs.

**Not for** lowering's output as Julia shows it (`code_lowered` shows `ir`'s `CodeInfo`, never a
pass's), or for the labelled linear form, which is `ir::linear`'s.

## What it offers

| Item | What it is |
|---|---|
| `XStmt` | A statement of the stage's IR (`specs.XStmt`): `Julia(Stmt)`, a statement as lowering made it. `Show` shows it as `ir` does. |
| `XCode` | The stage's code (`specs.XCode`): `code: Vec<XStmt>`, `CodeInfo`'s other fields as they are (`slotnames`, `nargs`, `isva`, `site`), and `facts: Facts` (#4054). |
| `Facts` | The analyses' results on one code (`specs.Facts`, #4054, layer 3; docs/design/phase-reification.md, 3.4): one `Option` an analysis of semantics' `phases::Analysis`, `None` when it wasn't computed or a transform dropped it: `effects` (the marks, #3912), `tail_position` (the places of the calls in tail position) and `defined_slots` (before each statement, the slots definitely defined). `Facts::none()` has none. |
| `Mark` | What is proved of a body (`specs.Mark`, #3912, layer E3 of #3687): why it is believed (`basis`), the type of the calls it is for (`entry`, #3952) and a type of what they return (`result`), its `effects`, the regime it holds under (`rely`), the `world` its proof read at, and all that the proof stands on (`reads`: with what the proofs of the marks it used read). A call may use a mark when its type is a subtype of `entry`; a body may have several. A body's marks are its `facts.effects`. |
| `Effect`, `Rely`, `Basis` | A mark's parts, by name: an effect of eval's effect record (`Nothrow`, `Quiet`, `EffectFree`, `HeapKept`, `Footprint`, `WorldStable`, `HandlersKept`); a regime (`Lawful`, `AllWrote`); a basis (`Proved`; #3913 adds claimed notes). What each says of a run is eval's. |
| `Reading` | One thing a mark's proof read, with what it found, to be found again at a frame's world: `LookedUp(ct, entries)`, a method lookup (the call's type, a Stage A handle, as `dispatch` takes it) and the method table's entries it found, by index (none: a failed lookup; more than one: an ambiguity; an entry is never rewritten, so its index names one body for good); `ReadGlobal(module, name, reach)`, a global and where the read ended (`Reach`): a constant's value and a global's declared type, never the value of a global that isn't constant, nor whether it has one, since an assignment opens no partition; `ReadFunction(module, name, declaration)`, a global read for the function it holds (#3914), which is a value, so an assignment can end it at once; `CallsEntry(module, name, values, entry)`, a call of a global's function on those values that dispatch runs the one entry for, interning nothing (#3914, E4 layer 4). A mark keyed by a world alone would survive a callee's redefinition (#3707). |
| `Reach` | Where a read of a module's name ended (`specs.Reach`, #3952), by the first world of the partition reached: `Own`, the module's own binding; `ImportOf`, its import's target; `Used`, a module it uses; `Implicit`, Base's or Core's name, or undefined; `Ambiguous`. |
| `embed(ci)` | `CodeInfo` into the stage's IR, equal to `specs.embed`: each statement as `Julia`, the other fields moved. Linear, and copies no statement. |
| `embed_all(cs)` | A program's method bodies into the stage's IR, equal to `specs.embed_all`: each embedded, in order. |
| `erase(x)` | Back to `CodeInfo`, equal to `specs.erase`: each statement as its Julia meaning (`erase_stmt`), the other fields moved. |
| `erase_all(xs)` | Method bodies back to `CodeInfo`, equal to `specs.erase_all`: each by `erase`, in order. |

The specs (`specs/Lib.antt`) also define statements by place, as an evaluator reads them (#2191):
`stmt_at x i` (from 1, `none` at 0 and past the end) and `julia_stmt_at c i`, the same on `CodeInfo`.
They define the Julia subset (`is_julia`, `julia_code`, `julia_only`:
no kind of the stage's own) and `well_formed x`, which is `ir.well_formed (erase x)`: `ir`'s checks,
dominance included, on the erased code, so no match on `Stmt` is copied here. A new kind adds its own
condition beside it.

### Notes: a body's annotations as claims (`src/notes.rt`, #3913)

Lowering drops `@assume_effects`, `@inbounds`, `@boundscheck` and `@propagate_inbounds` from the code. What
they claim is kept beside it, unproved:

| Item | What it is |
|---|---|
| `Effects` | The settings of `@assume_effects`, one flag each, in the order of rc2's `EffectsOverride`. A flag is a claim of the program's; `false` is no claim. |
| `Claim` | One annotation's claim: `Assumes(Effects)`, `Inbounds`, `Boundscheck`, `BoundscheckFlag` (`Base.@_boundscheck`), `PropagateInbounds`. |
| `Owner`, `Methods` | Whose code a note speaks of: the statement's own (`Top`); some of the methods made from the definition at a byte, their `site`; or a generator's closure, of its body or its condition. `Methods` says which: every one, the one with the body as written, those that lack positional argument `i`, or those that evaluate the keywords' default values. |
| `Note` | A claim and where it holds: its `owner`; `whole`, that code or a part of it; the annotation's bytes. |
| `Noted` | An `XCode` and its notes. |
| `positional(ci)`, `is_kw_body(ci)` | A method's place among its definition's, by its slots' names: how many positional arguments it takes, and whether it's the keyword body. |
| `owns(o, ci)` | Whether `o` is this body's owner. No body is a generator's closure yet: lowering doesn't make them. |
| `notes_at(ci, ns)` | The notes that this body owns, in order. |
| `noted(ns, ci)`, `noted_all(ns, cs)` | Lowering's code embedded, with its own notes out of a statement's. |
| `erase_noted(x)`, `erase_noted_all(xs)` | Back to `CodeInfo`, the notes dropped. |
| `codes_of(xs)` | The code alone, as a run takes it. |

The notes are beside `XCode` and not in it. An evaluator takes `XCode`, so that no run reads a note holds by type,
and a proof about a run needs no case for one.

Nor are they among `XCode`'s `facts` (#4054). A fact is an analysis's result: true of the code (`SoundFacts`),
dropped by a transform that doesn't keep it (`keep_only`), and computed again when it is asked for. A claim comes
from the source: it may be false, and once dropped no analysis finds it again. The two meet in a verdict (#3920): a
claim is proved by a mark in `facts.effects`, and the note stays as it was.

`lemmas/Notes.antt`: `erase_noted-noted` and `erase_noted_all-noted_all` (dropping the notes gives lowering's
code back), `codes_of-noted_all` (the code beside them is `embed_all`'s), `noted_all-at` (body `b`),
`notes_at-own` (a body has no note that it doesn't own), `lacking-given` and `lacking-lacks` (a default value's notes
are on the methods that lack the argument, and on no other), `written-given` and `written-defaulting` (never on the one
with the body as written) and `notes_at-append`.

`positional` finds a keyword body's and a sorter's function by lowering's names for these slots, which start with the byte
255. No parameter of a program has such a name, so `f(var"#self#"; k = 1)` doesn't mislead it (#3712).

### Exported lemmas (`lemmas/Embed.antt`, #1691)

`Rattle.xir.specs.Lemmas.Embed`, for lowering's execution proofs and the passes' proofs.

| Lemma | Says |
|---|---|
| `erase-embed` | `erase (embed c) ≡ c`, for every `CodeInfo`: `erase` is `embed`'s left inverse (`erase-embed-code` on the statements). |
| `erase_all-embed_all` | The same on a program's method bodies: `erase_all (embed_all bs) ≡ bs`. |
| `embed-injective` | `embed a ≡ embed b → a ≡ b`. |
| `embed-erase`, `embed-erase-bare` | On the Julia subset, `embed (erase x) ≡ bare x`, the code with its facts dropped (`embed-erase-code` on the statements); so `embed (erase x) ≡ x` when `x` has no fact. |
| `facts-embed`, `fact-embed`, `erase-facts`, `erase-bare`, `julia_only-facts`, `stmt_at-facts`, `well_formed-facts` | Facts have no Julia meaning (#4054, #3912): `embed` makes none, and `erase`, the Julia subset, statements by place and well-formedness don't read them. |
| `fact-with`, `code-with`, `code-keep_only`, `erase-keep_only`, `fact-keep_only`, `fact-keep_only-kept`, `kept-fact`, `keep_only-sound` | The table's laws: a result set is found; `keep_only ks` (what a transform does to the analyses it doesn't preserve) leaves the statements, drops each result not in `ks` and keeps the rest unchanged, so it keeps `SoundFacts` for a soundness that doesn't read the facts. |
| `embed-julia_only` | `embed`'s image is in the Julia subset (`embed-julia_code`). |
| `embed-length`, `embed-at` | `embed` keeps the length, and statement `i` of the embedded code is `at_map julia` of statement `i`. |
| `erase-length`, `erase-at` | The same for `erase`, with `at_map erase_stmt`. |
| `stmt_at-embed`, `stmt_at-embed-some` | Statement `i` of the embedded code is `at_map julia` of lowering's statement `i` (#2191); from `julia_stmt_at c i ≡ some s`, it is `some (julia s)`. A proof about lowering's code reaches the embedded code's statements through these. |
| `length-embed`, `slotnames-embed`, `nargs-embed`, `isva-embed`, `site-embed` | The embedded code's fields are lowering's: its statement count by `embed-length`, the rest by computation. An evaluator's frame for it is the same size. |
| `length-embed_all`, `embed_all-at`, `embed_all-append`, `embed_all-julia_only` | A program's bodies, embedded: as many, body `b` is `embed` of body `b`, a statement's new bodies append alike, and each is in the Julia subset. |
| `embed-well_formed` | `well_formed (embed c) ≡ ir.well_formed c`: `embed` keeps well-formedness, both ways. |

## How it is checked

- **Proofs:** `embed` and `erase` are proved equal to their specs (their loops' invariants in
  `proofs/Invariants.antt`, the rest by the tactic), and the lemmas above are proved for every code.
  Both functions end and never panic.
- **Tests:** `src/tests.rt` (`bazel test //crates/verne/xir:xir_test`) runs a method's hand-built
  code (a branch, slots, a vararg, a site) through `embed` and `erase` and gets it back field by field,
  with `well_formed`'s verdict kept; checks that `embed` puts each statement in place as `Julia`; that
  `embed_all` keeps the bodies' order and fields; and that `embed` makes no mark and a marked body erases
  to the code it came from.
- **Laws:** [`laws`](laws) checks the round trip on lowering's output: every top-level statement of
  the run corpus with its method bodies, and 2000 generated programs.
- **Runs alike after a round trip** (#1692), in the same package: on each evaluator, lowering's code
  runs alike before and after a round trip through `erase`, on the run corpus and 500 generated programs.
- **In lowering's proofs:** `Refine.antt` uses `stmt_at-embed` and `length-embed` for the run of embedded code.

## Pitfalls

None recorded yet.
