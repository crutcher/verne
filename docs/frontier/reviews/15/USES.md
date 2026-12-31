# What we do with RFC 15

*31 December 2026, against `main` at `85eb320d44`. [RFC 15](../../rfcs/15-two-runs.md) says what "the same run" means and how we
prove it. The [research map](README.md) keeps every idea. This page is the short one between them: what we can use first, in
which order, and what the first trials showed. It grows with the work; the epic is #4035.*

*Proved*: checked by AnTT. *Ran*: a program ran, with the numbers here. *Idea*: nothing more yet.

## The idea

**Change something, and know which programs can tell.** The something can be a function's code, a version of Julia, of `Base` or
of a package, or the engine that runs it all. Three things follow:

1. Verne may run changed code, and nobody has to trust whoever changed it.
2. An update comes with the list of programs that it can touch. The others need no new test.
3. Anybody may propose a change, a tool or a language model too, and a small checker with a proof decides.

**Where we stand.** 25 pull requests with 24,500 lines, a third of the lines merged, and no pass in the binary yet: `OptimizerPass` has no case. The
reason is one wall, and the next section is the door in it.

## What is RFC 15, and what only shares its idea

Three pieces of work ask "who can tell?", and they are kept apart:

| Piece | What it is | Where it lives |
|---|---|---|
| **Comparing two runs** | when two runs are the same, and the proofs | RFC 15, #4035 |
| **The list:** which programs does a change touch, and which changed code does no program enter? | a tool for repairing and releasing our build of Julia. It needs no proof | #4042, in the process for repairs |
| **A pass in the binary** | `verne` simplifies code before it runs it. RFC 15 gives the proof that this is safe | #4036, behind the check of #4418. No hurry: the language goes first, and the effects work looks at the check before it's built |

The page covers all three, because each result here helps the others. What an update of a package changes for a user stays a later aim (#3084).

## The door: ask when a function's body starts

Every theorem so far asks for something about the whole program: "nobody ever binds `+`". The binary can't know that. But a
running body doesn't care about ever. What it reads is fixed by its version (world age) when it starts.

- **Proved for `+`:** if Main's `+` leads to Base's at the version a statement starts at, then after every run from there a read at
  that version gives Base's `+`, or Verne refuses (R4126). One look at the process, and nothing asked of the program. Two small runs
  meet all premises. Open: the same before each step, and one premise for the process that programs start from.
- **Ran:** before 8,299 of the 8,309 top-level statements in our 1,083 test programs, the common operators are still Base's. So the check nearly
  always says yes. In 1,192 statements that define something and then call, it has to sit at the call.
- **The refusal can go:** Julia keeps the old meaning there (#4417).

**One check can serve all users** (#4418), as readings that a body's mark records (#3952): "`+` ends at Base's" and "dispatch finds Base's method for
two `Int64`" (#4415). A pass asks for them, a claim about effects asks for argument types on top (#3687, #3914), special code for a value.
The body as written stays beside the changed one: if the check says no, that one runs, and nothing has to be undone.

## The first trial: what can a new version touch?

Our repaired build of Julia 1.14.0-rc2 has numbered releases. We flagged every definition of `Base` and the standard library that release 5
changed against release 4, and ran 1,003 comparison programs on both (*ran*).

| | |
|---|---|
| finished on both | 998 |
| reach a changed definition | 998, since all of them use one that changed: `_promote` |
| the same without `_promote` | 558 on the list, **440 not** |
| changed answers | 89 |
| of these not on the list | 12: one through `_promote`, eleven where the change is in C code or in lowering (by their subjects) |
| **changed definitions that no program enters** | **151 of 293** |
| changed definitions behind a changed answer, middle of 77 | 4; at most 3 for half of them |

**What it gives, already without a proof**
- **Fewer tests after a repair:** first the programs that reach it. Of the changed definitions that are reached at all, half are reached by at most 4 programs.
- **The blind half:** the list also says what no test looks at. Side effects hide there. A repair whose code no program enters isn't tested, however many programs passed.
- **A changed answer names its few suspects,** without building one version after another.

**What it doesn't see, and what would help**
- *C code and lowering.* For lowering, compare each method's lowered code in both versions: a method whose code differs counts as changed. For C, a list by
  hand of what each part serves (subtyping, layouts), and there everything is tested, as today.
- *A definition that everything uses.* Compare its answers in both versions, call by call, on the arguments that the programs give it. Then only calls that differ count.
- *Programs that take another way each time* (time, random numbers, tasks): they stay on the list.

**From a list to a guarantee.** "Reaches nothing that changed, so gives the same" is a theorem about two runs, and most parts of it are there for Verne's own
evaluator: a new method that a run never finds changes nothing (#4048), the same answers at the calls that are made give the same run (#4039), what a program leaves
alone (#4408). For Julia itself it stays a tested claim. Entries 52 to 57 and 107 of the map belong here.

## The uses, in order

| | What becomes possible | An example | What is missing | What would show that it doesn't work |
|---|---|---|---|---|
| 1 | **What can this update touch?** (#4042, #3084) | "`nextprod` changed. 3 of your 40 scripts reach it, here they are" | a tool; comparison by value; C and lowering | a changed answer from Julia source that isn't on the list; none so far |
| 2 | **A pass in the binary** (#4036) | `f(x::Int64) = (x + 1; x)` runs without the sum, until the program defines its own `+` | the check at the start; #4053; #4417 | one test program with another output |
| 3 | **Any proposer, one checker** (#4043) | "line 7 isn't needed." "No: it can throw if `v` is empty" | calls in the code; facts from marks | it refuses most right changes. Without calls: no wrong one of 111,151 got through, and 52,789 right ones were refused |
| 4 | **Special code with the general code behind it** (#4050, #2922) | `power(x, 3)` runs as `x * x * x` | the check; one more level of depth (#4106) | "if check, special, else general" at the smallest depth |
| 5 | **A proved faster method in place of Base's** | `hash` of two words, from Base's own text (#4271, #4272) | the check; #4039, #4047 | a search with an unknown function that throws |
| 6 | **Tasks, replay, two engines, GPUs** (#4046, #4044, #4051) | the same answer from two engines, for all programs and not for the tested ones | a build with tasks; #3669 | two tasks that each make a cell, in all orders |
| 7 | **Floats up to a named bound** (#4049, #4096) | a sum in another order, with the bound said aloud | somebody who wants one | twice ε isn't ε |

## Verified Base beside it

A pass needs facts about Base's own functions, and proving them has become cheap: 1 to 10 seconds each, for all arguments, in the process that every
program starts from (*proved* for `isnothing`, `>` and `checked_add`; `gcd` with its loop after the whole prelude). Nobody uses yet what such a function *returns*, so
we go on along a narrow front (#3905):

1. **Keep the laws cheap** (#4420). A law about the starting process took 50 million checker steps, which is the limit. With the prelude parsed once it takes about 10.
2. **Facts about all 171 bodies at once.** First the one that use 2 asks for: a call of the program's `f` never enters one of them.
3. **One repaired function, proved to agree with Julia wherever Julia is right:** `gcdx` (#4116), where our repair had lost right answers (#4422). If that works, proofs of repairs become a use of their own.

## What to build

| Line | Steps | Go on when |
|---|---|---|
| **A. The list** (#4042), with the process for repairs | the programs that a repair reaches, run first; what no program enters; then comparison by value | each step: no changed answer off the list that comes from Julia source |
| **B. The first pass that runs** (#4036), once the check's design is agreed | #4417 and #4053; the check at the start with one theorem; an unused sum goes in the binary; then folding and inlining with the same check | all conformance programs agree, with the pass on |
| **C. One walk** (#4419) | a run is a chain of a few kinds of change. A property of the process needs a lemma for each kind, and no walk of its own through the evaluator (15 walks and 11,844 lines on `main` today) | a new property costs less than 200 lines; if not, say which statement doesn't fit |
| **D. Base** | the three steps above | as there |
| **E. The checker** | after B's theorem: calls, with facts from marks | by the list of right changes that it refuses, most frequent reason first |

A and C wait for nothing, and D neither. B waits for the check, whose marks are those of the work on effects.
**Left to others:** effects through calls (#3914), dispatch (#3782), tail calls.

## More ideas, each with a first try

*None of these has been tried.*

- **Which of Verne's own tests does a pull request need?** The same list, for the prelude and the evaluators, before a handoff. *First try:* the last 20 merged changes to the prelude: would the list have left out a test that failed?
- **Make a test for the blind half.** For a changed definition that nothing enters: search arguments from its signature until it's entered, then ask both versions. *First try:* ten of the 151.
- **Shrink a failing program with a proof.** Lines that can't matter go, by the checker of #4043, and need no new run. *First try:* our longest bug reports.
- **"Is my rewrite the same?"** for a user who cleans up a function: yes with a proof, or the input where the two differ. *First try:* pairs of old and new code from `Base`'s history that were meant as pure clean-ups.
- **Which repairs do I need?** For a user who can't move to a new version: the smallest set of repairs that their programs reach. *First try:* the comparison programs of one topic.
- **Keep what is still valid.** Compiled code, stored results and proofs that rest on nothing that changed. *First try:* count, over the last release, how many stored answers could have been kept.
- **Explain a difference between two engines** by the first changed rewrite, not by the first different output (entry 58). *First try:* the known differences between Julia compiled and `--compile=min`.
- **What a claim rests on, shown to people:** each "never throws" with the readings it needs, so that a new method shows which claims it ends (#3914, #4415).

## What went wrong so far, so that it doesn't again

- **Theorems whose premises no real run meets.** Now each shows a small run from the binary's own start that meets them all.
- **A relation that allowed too much:** any output for a run that never ends (repaired), and still for an input that Verne refuses (#4053).
- **Claims about Julia that are false:** "each entry of a body declares the same types" (a loop over types gives one body two methods), "below a leaf type means equal" (`Union{}`).
- **Proofs that broke when something else landed,** about 12 in two days, mostly by a new field. Line C is the answer.
- **Counting only what passed.** The trial above looked complete until we counted what no program enters.
