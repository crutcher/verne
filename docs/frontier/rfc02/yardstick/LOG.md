# Log of `yardstick`

The question: how many programs that nobody of us chose does the definition of Julia (`../definition`) get right?

## Forecast (written before any count; unchanged since)

Of the programs that ended or stopped: `tests/conformance/run` 75% as rc1; the examples of `Base`'s documentation 50%, since most show an array or a
type, and printing a type stops; all together **55% as rc1, 43% stop, 2% differ**. Without the stop at printing types: 75% as rc1. A tenth can't be wrapped.
Reached: 230 of the 310 written primitives, 85% of the step's cases.

## How it counts

A program is *right* only if two things hold. The checker says that the wrapped program ends and writes as the same wrapped program does in rc1; and the bytes that
the definition wrote are the bytes that rc1 (x86) wrote when it ran the untouched file. Addresses (`0x` and 16 digits) count as equal. An example of the documentation
is cut into its inputs, and each is shown, or its error is, as a session shows it.

**Does it object?** Five altered expected answers, none accepted: a letter, a missing byte, a byte too many (verdict 4 each), another name in an error (verdict 2); and in
rc1's own answer to the untouched program, a letter and a missing byte (*wrapping*). The unaltered one beside them: verdict 1.

## Where rc1 on ARM (M2 Max) and on x86 answer otherwise

All 1,241 programs were run twice on each. Six write something else, apart from paths:
- `run/intrinsics`, `unsupported/intrinsic_top_level_profile`, `unsupported/intrinsic_value_profile`: the sign of a NaN that arithmetic makes.
- `unsupported/intrinsic_top_level_muladd`, `unsupported/intrinsic_value_muladd`: `muladd` rounds once on ARM, twice on x86.
- `iddict-0`: the order of an `IdDict`, which goes by addresses. Two runs on x86 gave the same order, so two runs don't show everything that is chance.

**Images in two passes.** An image holds what a program reaches in rc1, so the exporter first runs it to its end, for a million steps at most. That gave 864 of 1,241
images. Of the other 377, 280 weren't over: 259 of those show a type, and there rc1 goes through all names of `Base`, while the definition stops at once. To
call them "too long" would have been a limit of the tool. So the rest got a second pass (`UNTIL_UNWRITTEN=1`): the exporter's run ends at the first C function that
the definition has no row for, since the definition can't get past it, and the image has what is needed up to there. **The checker still has to say that it stops**;
and if it went on instead, what it writes is compared with the untouched run in rc1 as for all others.

## What a count costs

`needs.tsv` has each program's moves, seconds and memory, and `yardstick.py needs` writes it. `judge` reads it, and starts no program in a round that gives it less
than it needs. `gb_held` is the most that it held, `gb_to_give` a fifth more, or twice the limit that it filled. Seconds depend on the machine and on what else it ran.
- **Memory is what limits, not time and not cores.** Of the first 1,067 answers 992 took under 60 s and 7 over 300 s; those without an answer had filled their memory.
- An M2 Max with 32 GB does six at once with 5 GB each. With ten it swapped (4 GB in 25 s) and finished no more of them than before.
- The big ones belong on the machine with most memory. Several judges can share a list: one from the front, one `FROM_THE_END`, and `KEEP_FREE` so that none starts
  while memory is short.
- The first count went wrong in one costly way: 60 s and 3 GB for all, then 300 s and 5 GB, then 10 GB, so the big programs ran up to three times.

## Causes known before the count

- Printing a type looks through all names of `Base` (`jl_module_names`) and stops: counted apart.
- F38 of the register on `rfc02/trunk`: the definition makes up a layout for types that have none (`Vector{T}` with a free `T`, `Real`, `Tuple{Real}`), where rc1 has a null
  pointer. Programs that differ through it count as *differs*, with this cause; it isn't repaired while the count runs.

## The first count: no repair, and written down before any cause was looked at

The definition as given (commit 5d2c9b0e; sha256 of its `src/*.antt` as measured, without its examples: `78fee701bdd0`…). Each program may make a million moves; `table.tsv` has each one.

| | tried | right | stops | no answer in 10 GB | differs | wrapping | chance | not wrapped | **right of those that ended or stopped** |
|---|---|---|---|---|---|---|---|---|---|
| `run` | 189 | 145 | 8 | 14 | 15 | 1 | 0 | 6 | 86.3% |
| `unsupported` | 44 | 37 | 3 | 0 | 2 | 0 | 0 | 2 | 88.1% |
| documentation | 1008 | 462 | 444 | 26 | 4 | 1 | 5 | 66 | 50.8% |
| **all** | 1241 | 644 | 455 | 40 | 21 | 2 | 5 | 74 | **57.5%** |

*Wrapping*: right as the wrapped program, but the untouched file writes something else, so it's my wrapping that differs. *Chance*: rc1 itself writes something else
each time. Of the 40 without an answer 8 were over a million steps in the exporter. The deliberate differences aren't sorted out here yet: they're among *differs*.

## What the first count shows, cause by cause (nothing is repaired)

**The 21 that differ.** 14 are right: in 13 a type that the program made has another number in the image than in the run, so equal errors looked unequal; in `run/type_error`
the expected value was the exporter's mistake. All 14 agree with the message that rc1 prints. 2 differ on purpose (one NaN, DECISIONS.md, 3). 4 (`array-3` to `array-6`) had an
image without a program, and are exported again: the definition stops in them. 1 is a mistake, the first below.

**Mistakes of the definition:**
1. `run/struct_field_type_error`: for a field whose type is no type rc1 says "in Q, in type definition, expected Type"; here it's "in typeassert".
2. `run/blocks`: it stops with `impossible: "a statement's value before it has one"`. In code that comes as data, as each top-level statement does, `src/Code.antt` reads a
   statement that is only `nothing` as `skip`, and `z = begin end` reads its value later. (In methods the exporter knows the difference.)
3. The field `world` of an `UndefVarError` is an `Int` here and a `UInt` in rc1 (`undefined_name` in `src/Globals.antt`). `Base`'s hint for that error then finds no method, so
   every program that shows such an error stops.

**Mistakes of the images**, corrected in `tools/export.jl`; the programs run again with the same definition:
- An image said that a name means nothing in `Main`, also if the program itself says `using` and gets it that way: then the definition called it undefined.
- The definition's path differs a little from rc1's without being wrong: keys collide in other places of a hash table, a `GlobalRef` hasn't its binding at hand. The methods on that
  path weren't in the image, and it stopped with "this image has no method".

Suspected, not explained: `expr-4` (a `@generated` function at top level) stops after 94 moves, because the definition throws "TypeError: in new" where rc1 goes on. The two `muladd`
programs of `unsupported` stop for a deliberate difference: `muladd` is fused here, so another number is printed, by methods that rc1's run didn't need.

## What printing a type costs, before anybody repairs it

`print(Int64)` takes 25,106 steps in rc1's own code, and `print(Vector{Int64})` 496,172: `make_typealias` in `base/show.jl` looks at each of the 7,918 names of `Base` and asks
of each type among them whether the printed one is an instance of it. The checker takes 3 to 6.5 GB for 100,000 moves, so one printed type is some 15 to 30 GB and 5 to 10 minutes, and
two of them come to a million moves. It also needs more than the row that is missing: `jl_module_names`, then `jl_type_intersection_with_env` and `jl_find_free_typevars`, and an image
with all names of `Base` and what they mean, where one has some 500 now.
So with these rows most of the programs that stop there would be "not over after a million moves", and not right. In the exporter's first pass 280 programs were just that.

## The first count, corrected

The same definition (sha256 `78fee701bdd0`…) and the same programs. What changed is only on my side: 47 images were made again, the big programs got as much memory as they
needed (up to 34 GB), and the endings are compared as said above. `table.tsv` has each program; `table-as-first-counted.tsv` is the table before.

| | tried | right | stops | no answer | differs | on purpose | wrapping | chance | not wrapped | **right of those that ended or stopped** |
|---|---|---|---|---|---|---|---|---|---|---|
| `run` | 189 | 171 | 7 | 3 | 1 | 0 | 1 | 0 | 6 | 95.5% |
| `unsupported` | 44 | 37 | 1 | 0 | 0 | 4 | 0 | 0 | 2 | 97.4% |
| documentation | 1008 | 489 | 440 | 6 | 0 | 0 | 2 | 5 | 66 | 52.6% |
| **all** | 1241 | 697 | 448 | 9 | 1 | 4 | 3 | 5 | 74 | **60.8%** (697 of 1,146) |

Of the 448 that stop 349 print a type (`jl_module_names`). Without those programs: 697 of 797, 87.5%.
The other 99, by reason: `jl_matching_methods` 25; no method for a call 17 (14 through mistake 3 above, 1 is the suspected one, 2 are not explained); `ios_file` 15; GMP 7; `llvmcall` 5; 30 more for 20 reasons.
No answer: 8 were over a million steps in the exporter, and for `run/many_methods` the checker wanted a table of 68 GB.

## The second part: what the programs reach

`yardstick.py reach` makes each program's moves once more, with a note of each: the statement, its right side, its operands, what is called, and what comes next. Two checks of the
counter: for `run/abstract_undefined_super` the notes add up to the moves that the checker counted (22,341); and the exporter lists on its own which primitives a program asked rc1
for. In all of the first 1,090 programs each intrinsic that the counter saw is in that list, and of the C functions all but a few, nearly all of them those where the definition stops.

Found on the way, not repaired: **mistake 4.** `struct A{T,N}; a::Union{Nothing,A{T,1}}; end` is a valid type in rc1, and here a TypeError: `resolved` in `src/Define.antt` takes no parameter
that is a number where a type of the group is applied. None of the 1,241 programs has one.

## The grader, corrected after an outside review

The review named three loose places in `table`. Checked on the records, without running the definition again:
- **Any `0x` with 16 digits counted as equal to any other**, though Julia writes an ordinary `UInt64` that way. Of the 697 that were *right* none needed it: in each the bytes are rc1's own.
- **"Writes otherwise" (verdict 4) could become *right*** if only stream 2 differed. None of the 697 had it.
- **Both runs of rc1 used one folder.** Of the 199 programs that mention a file or a command one was spoiled by that: `file-0` looked like chance, and it is a stop (`uv_fs_mkdir`).
  `cmd-0`, a stop, writes its lines in either order, by chance.

And one that the review only came near: `table` didn't compare stream 2 with the untouched run. **In 15 programs that counted as *right* the untouched file also prints a warning there**
("Assignment to `x` in soft scope is ambiguous"). rc1's lowerer prints it, and the lowering is done before the definition begins, so the definition never says it. They are *wrapping* now:
`C142 C144 C188 D0245 D0258 D0260 D0305 D0502 D0737 D0740 D0786 D0787 D0817 D0828 D0884`.

Now every byte of both streams counts, and the exit status. The text that rc1 prints for an error that nobody caught is still left out: the exception itself is compared, field by field.
Ten altered or unaltered records show it: a digit of a hex number, a byte, a word on stream 2, another status, a verdict of 4 are all refused.

| | tried | right | stops | no answer | differs | on purpose | wrapping | chance | not wrapped | **right of those that ended or stopped** |
|---|---|---|---|---|---|---|---|---|---|---|
| `run` | 189 | 168 | 7 | 3 | 1 | 0 | 4 | 0 | 6 | 95.5% |
| `unsupported` | 44 | 37 | 1 | 0 | 0 | 4 | 0 | 0 | 2 | 97.4% |
| documentation | 1008 | 477 | 441 | 6 | 0 | 0 | 14 | 5 | 65 | 52.0% |
| **all** | 1241 | 682 | 449 | 9 | 1 | 4 | 18 | 5 | 73 | **60.2%** (682 of 1,132) |

Without the 349 programs that stop at printing a type: 682 of 783, 87.1%. If the 15 counted as wrong and not as *wrapping*, it would be 682 of 1,147, 59.5%.

## What they reach, all of them

**The 1163 programs that the checker answered, 56,876,083 moves**, the same definition as in the counts. In each the notes add up to the moves that the checker counted.

- **Written primitives reached: 215 of 310.** `reach.tsv` has each with how often it ran and in how many programs; the 95 with a 0 are the rules that no program reaches: the fast-math
  operations, atomic operations on pointers and on fields, the collector's switches, clocks, threads, `ios_*` streams, an `exit`, and single ones such as `udiv_int`, `srem_int` and `ne_int`.
- **Cases of the step reached: 40 of 45.** The cases are the constructors that `Step.antt` splits on: 12 statements, 2 other things that a task does (a call that comes next, a wait) and 2
  inputs from outside; 12 right sides; 12 outcomes; 5 operands. Not reached: an exception or an event from outside, `cfunction`, an opaque closure, and a program that leaves with `exit`.
  The host here never sends the first two.
- The thirty that run most (runs, and programs): getfield 1341612 (1143), isa 1017870 (1163), egal 789898 (1143), tuple 599942 (1137), bitcast 509660 (1139), typeassert 481064 (1163), and_int 421636 (1128), typeof 375383 (1138), getglobal 308038 (1145), apply_type 272770 (1149), add_int 263847 (1134), sle_int 239834 (1085), _apply_iterate 229560 (1133), slt_int 164832 (1140), sub_int 162274 (1070), not_int 161944 (1138), fieldtype 144438 (1142), sizeof 129760 (1128), ult_int 103291 (1025), memoryrefnew 80862 (1009), ifelse 78705 (1038), zext_int 78459 (1048), nfields 59119 (1021), neg_int 57360 (1024), shl_int 51692 (1020), lshr_int 44761 (882), or_int 43732 (790), trunc_int 39520 (1163), sext_int 38069 (1163), xor_int 33320 (1035).

## The attacker's part, and the count after it

A fresh agent got the claims and the files. Each point below was checked again before it went in.
- **12 of the 15 programs with a warning on stream 2 are right after all.** `show_inputs.jl` itself assigned a plain `x` in a `try` at top level, which warns once an example has made a global `x`. With
  names that no example has, rc1 prints no warning, and `channels-1` prints what the definition says. Only `C142`, `C144` and `C188` warn by themselves.
- **15 programs carried mistake 3 unseen.** They end with an `UndefVarError` that nobody caught, and an expected exception leaves its world out, since rc1's worlds have other numbers. Now its type counts.
- **"Chance" hid 4 stops.** A stop is one whatever rc1 prints each time.
- **"Can't be wrapped" hid 5 programs** that the exporter dropped when its own answer wasn't rc1's (`JUDGE_ANYWAY=1` keeps them, since rc1's own answer is compared anyway): a stop, two or three deliberate
  differences (`@boundscheck`, `Base.return_types`, one NaN), and one chance.
- Not compared, in 90 programs that end with an error nobody caught: the text that rc1 prints for it. In `C119` and `C120` the message isn't compared either, since rc1 builds it lazily.
- The primitives and cases that programs reach: recomputed from the notes, the same numbers. "Reached" means called: `jl_toplevel_eval_in` and `jl_get_module_of_binding` were only reached by programs that
  stopped there.
- Older than the repairs, in `src/Define.antt`, and not repaired: rc1 checks a struct's supertype before its fields; a field of type `Vararg` is a TypeError in rc1 and accepted here; a supertype that is no type is
  told with other words. An image says of a name that `Base` hasn't got that it is a constant without a value, so the hint for it differs.

## The final numbers

**The numbers `C001`, `U001`, … are those of the saved tables,** as `collect` gave them at `3963002cf`. It numbers the files in order, so they shift when a test is added: in a checkout of 2026-12-27 only 13 of
the 233 conformance programs still have theirs (`C105`, `run/many_methods` here, is `C150` there). The 1,008 `D…` haven't moved. Compare by name; `../evaluator/count.ts` does.

**Before the repairs** (definition sha256 `78fee701bdd0`…, `table.tsv`) and **after** them (`2ef5da5941b0`…, `table-repaired.tsv`). After them 214 programs were judged again, on the same images: all that define a struct,
show an `UndefVarError`, throw anything, or have a statement that is only `nothing`. The others keep their answers.

| | tried | right | stops | no answer | differs | on purpose | wrapping | chance | not wrapped | **right of those that ended or stopped** |
|---|---|---|---|---|---|---|---|---|---|---|
| `run`, before | 189 | 154 | 7 | 3 | 16 | 1 | 3 | 0 | 5 | 87.0% |
| `unsupported`, before | 44 | 37 | 1 | 0 | 0 | 5 | 0 | 0 | 1 | 97.4% |
| documentation, before | 1008 | 490 | 446 | 6 | 0 | 1 | 1 | 1 | 63 | 52.4% |
| **all, before** | 1241 | 681 | 454 | 9 | 16 | 7 | 4 | 1 | 69 | **59.2%** (681 of 1,151) |
| `run`, after | 189 | 170 | 6 | 3 | 0 | 1 | 4 | 0 | 5 | 96.6% |
| `unsupported`, after | 44 | 37 | 1 | 0 | 0 | 5 | 0 | 0 | 1 | 97.4% |
| documentation, after | 1008 | 492 | 444 | 6 | 0 | 1 | 1 | 1 | 63 | 52.6% |
| **all, after** | 1241 | 699 | 451 | 9 | 0 | 7 | 5 | 1 | 69 | **60.8%** (699 of 1,150) |

**Corrected 2026-12-28: two of these *right* don't count,** D0331 (`int-6`) and D0856 (`docs_basedocs-63`). Both ask for `ans`, which `show_inputs.jl` leaves at `nothing`, so the answer that was compared isn't what Julia shows ([last-answer](../last-answer)). Without them it's 679 of 1,149 before (59.1%), 697 of 1,148 after (60.7%) and 642 of 1,118 as first counted (57.4%). The tables above and the saved ones are as they were counted. No other example that uses `ans` was right.

31 of the 214 changed, each touched by one of the three mistakes: 18 are right now (`run/blocks`, `run/struct_field_type_error`, 14 that end with an `UndefVarError`, and `docs_basedocs-51` and `logging_logging-0`), a warning about
scope puts `run/undef_local` into *wrapping*, and 12 stop later, at `jl_module_exports_p`. Of the definition's own 220 programs in three files none changed, on the same images.

An error that nobody caught is now also refused if one of its fields hasn't the type that its struct declares, whether the expected value has that field or not (`all_typed` in `definition/tools/running.py`).

**Against the forecast:** `run` 87% (forecast 75%), documentation 52% (50%), all 59% (55%), differ 1.4% (2%), without the stop at printing types 85% (75%), not wrapped 6% (10%), primitives reached 215 (230), cases of the step 89% (85%).

## The count today

**On the definition of `b4167253b` (sha256 `1b266524c246`…), 2026-12-27: 716 right, 442 stop, 5 differ, of 1,163 that ran.** One more is skipped (`run/many_methods`), so 1,164 have an image, and 77 of the 1,241 have
none. Without the two examples that are right only with our script ([above](#the-final-numbers)) it's **714 of 1,161.** Counted by the evaluator, which isn't proved, in 7 min 30 s on 20 cores. The command is in [its README](../evaluator/README.md#the-commands).

- **The images come from two folders.** 42 programs were exported again for `-C x86-64` and replace the older images. Of these 42, 40 are right; with their older images 15 are. With the older images alone it's 691.
- **None of the 5 is a mistake that we know of.** `run/intrinsics` and two of `unsupported` print a NaN, of which there is only one here (`../definition/DECISIONS.md`). `channels-11` prints an address,
  which is another one in each run of rc1 too. In `run/type_error` the image expects the wrong exception; the definition's is rc1's.
- **347 of the 442 stop at the names of a module,** which `Base` looks through to print a type. The older images were made before the exporter wrote these names down in order. How many of the 347 would be right with
  images made anew hasn't been measured.
- These verdicts are the evaluator's. The tables above also have verdicts given by hand (`on purpose`, `wrapping`, `chance`), so 716 goes with the 705 of C24 and not with the 699 above.

## Checking the original scripts

The 716 above are **image matches**. Applying the direct comparison to
that same definition and its archived rc1 results gives **707 right,
441 stops, 14 differences and one unstable reference** out of 1,163.
The evaluator reports for the first collection use definition digest
`1b266524c246`. Repeating the 42 replacement runs on that definition
gives 40 matches and two stops. Use all 53 refreshed reference pairs
in `corrected-x86-64/rc1`, even for IDs without a replacement image.

Nine agreements with the wrapper fail on the original file. C018, D0814
and D0815 print different closure numbers. C142, C144 and C188 lose
soft-scope warnings. D0308 retains a weak reference, U005 executes a
bounds check, and D0109 prints an empty vector with element type Any.
One stop, D0207, writes the prompt value before the child writes 1.
The archived reference shows the opposite order. The current prompt
driver flushes the display before each input.

Of the previous five differences, D0203 prints a changing address.
C095, U021 and U023 expose NaN bits. C177 agrees on the direct streams
and status but fails the wrapped exception check. No comparison of the
script's exception message is implied.

The older hand-reviewed tables are historical records. The 705
theorems in C24 concern runs from images. The reviewed table calls
698 of these right, five wrapping differences and two deliberate
differences. C177 was accepted by hand, giving 699. The change to
the comparator does not change what the theorems state.

## The joined rules on the same 1,163 inputs

With Julia 1.14.0-rc1, use `-O1 --startup-file=no --threads=1 -C x86-64`.
The definition digest is `394acadbd0ff`. Keep the original IDs and
the one-million-move budget. C105 remains outside the 1,163. Rebuild
the runners from the current `running.py`, including the new guard
on missing methods. Run every input twice with the current prompt
driver, each time in a clean directory.

| Inputs | Right | Stopped during evaluation | Refused at export | Different | Unstable |
|---|---:|---:|---:|---:|---:|
| Saved images with new runners | 719 | 426 | 0 | 17 | 1 |
| After 28 new export attempts | 731 | 416 | 13 | 3 | 0 |

The first row uses 1,121 images from `corrected` and 42 replacements
from `corrected-x86-64`. The second keeps 1,135 of those images and
refreshes two groups. They are the 14 previous discrepancies, counting
the changing address in D0203 and leaving out the old display-order
problem D0207, and all 14 prompts reading `ans`, including `2ans`.
Keep refusals even if the older image could run. Use
`UNTIL_UNWRITTEN=1` on the prompt refresh. Four scripts with warnings
or an exception were exported and run again without that cutoff.
The direct and wrapped executions use the same input path.

* C018, D0814 and D0815 regain their original closure numbers. C142,
  C144 and C188 regain their warnings with the correct source path.
  C177 now gets the same TypeError in both runs. The exporter's own
  condition used to assert Bool before branching, which changed the
  operation named in the exception.
* D0331 and D0856 had stale prompt values. D0465 and D0833 even emitted
  an error before stopping, violating the prefix check. These four and
  D0765 now agree. Nine other prompts reading `ans` reach the export
  step limit.
* The exporter refuses C095 (NaN bits), D0109 (inference), D0203 (task
  address) and U005 (bounds check) because discovery and native Julia
  disagree. The changing address is counted only once.
* The three differences remain visible. In D0308 the model retains
  `WeakRef("another string")`. Julia has cleared it to `WeakRef(nothing)`.
  This host supplies no collection event. In U021 and U023 Julia's
  top-level `ceil_llvm` preserves the signalling NaN bits
  `9218868437227405313`. The definition uses `9221120237041090560`.
  See [decisions 3 and 6](../definition/DECISIONS.md).

Of the 416 evaluation stops, 344 lack binding order, 21 lack evidence
for a missing method, 12 ask for `jl_module_exports_p`, six need a
complete inventory for reflection and 33 have other reasons.
An old image can stop for missing data a new export would supply.
This is a count with reuse, not a full re-export.

## Checking omitted methods on the same 1,163 inputs

Use Julia 1.14.0-rc1 with `-C x86-64`. Give each input its own fresh
image and a million moves. Use `UNTIL_UNWRITTEN=1` during export.
Compare each evaluation with both the wrapper and the two direct
runs of the original input. The evaluator is unproved.

| Images | Right | Stopped during evaluation | Refused at export | Different |
|---|---:|---:|---:|---:|
| Previous count with reuse | 731 | 416 | 13 | 3 |
| New exports with the guard | 660 | 223 | 277 | 3 |

The first export pass precompiled the exporter in a private Julia
module. Reference processes never load it. The ordinary script driver
then repeated every loss, every discrepancy and every export refusal
below the step cap. These later results take precedence. Two scripts
share a filename during export. Run D0383 and D0384 in series.
The script driver must visit the prelude explicitly. Its parent has
no binding in Main. Missing the existing constructor of `Prelude.Entry`
can hide even the difference in D0308.

Of the 731 previously right, 631 remain right. Every other one stops.

* 89 calls involve a declaration added after export. The index lacks
  a branch for the new callee or argument. 57 stop at `getproperty`
  on a new type. Defining a type can reach this call before running
  the method the example set out to test.
* Seven more lack a branch. C076, D0558, D0844 and D0893 ask for
  `cconvert(Int32, ::Bool)` where the index covers Int64. D0691 and
  D0692 ask `isabstracttype` about the body of Rational. U012 uses a
  union as a constructor. Its callee has no nominal key.
* Three reach a leaf requiring exact arguments. A repeat with a
  diagnostic at the refusal found no exact tuple for Generator
  in D0626 or for NamedTuple in D0748 and D0981.
* D0607 runs `mapreduce(x -> x^2, +, [1:3;])`. Its stop is the new
  refusal to judge an unbounded tuple using two representatives.
  See [the four counterexamples](../choosing/README.md).

Of 416 previous stops, 29 finish correctly, 123 stop again and
264 now fail at export. The new images also replace stale ones.
For example, 15 of the 29 had lacked the order of bindings.
All 13 previous export refusals remain refusals. The 277 refusals
include 266 over the discovery limit, eight disagreements with
native Julia, two changes to a program global and one unsupported
JuliaSyntax object. No previous match was lost to the export limit.

Of the 223 stops, 204 lack method evidence, two hit the tuple rule
and 17 reach unsupported operations. The same three outputs differ
as before. D0308 retains the string after collection. U021 and U023
change the signalling NaN bits. No other completed program differs.

## Calling methods on new types

| The same 1,163 scripts | Right | Stopped | Not exported | Different |
|---|---:|---:|---:|---:|
| Before checking omitted methods | 731 | 416 | 13 | 3 |
| First guard | 660 | 223 | 277 | 3 |
| [Guard on new types](../definition/README.md#checking-a-method-choice) | 776 | 107 | 277 | 3 |

All 660 matches held. All hundred losses above returned, including
the 57 at `getproperty`. Another 16 previous stops now agree with
Julia. C162 tests struct constructors, D0162–D0168 describe binary
platforms, D0280, D0282 and D0284 exercise atomic field operations,
and D0900–D0904 use annotated strings. The three differences are still
D0308, U021 and U023.

Of the 107 stops, 84 still lack method evidence. The other 23
reach unsupported operations.

This pass replayed 742 images and kept the 277 export refusals.
It exported the 100 losses again and 44 other calls missing method
evidence. Of 67 stops at `getproperty` with a zero key and a Symbol,
the first six served as controls. All six still stopped. The other
61 used saved images. A second export with the ordinary Julia driver
checked 26 of the new images, including all 16 additional gains.
The [forty dispatch tests](../definition/tools/programs/dispatch) are
separate from this count.

The one-million-step limit runs out during discovery, before the
exporter builds the index. In C031, D0005 and D0028 the search for a
type alias while printing was on the stack at 372, 364 and 294 of 401
samples taken every 2,500 steps. At a five-million-step limit those
three exported after 3,084,232, 1,201,961 and 3,962,750 steps. Each then
stopped at `getproperty` on the body of `StridedArray`. The program
`println(Base.StridedArray.body.var isa TypeVar)` reaches that stop
in 59 steps. These trials did not change the count.
