# RFC 15: When two runs are the same, and how we prove it

> **Verdict: open, for comment.** Text only; no running work waits for it. Tracking issue: #4035. It builds on #3908, #3915,
> #3963 and RFC 10 (#2922). **Everything else that we want to look at is in the [research map](../reviews/15/README.md)** (its short version: [what we do with it](../reviews/15/USES.md)), each
> with a first experiment.

*31 December 2026, against `main` at `0ec2cc4796`. "Julia" is 1.14.0-rc2. **Proved**: AnTT accepted it, no holes. **Ran**: seen
on a program. **Read**: from the source, on `main` or the branch of the issue named. **Toy**: proved for a small language or
machine, not for Verne's own. Paths are under `crates/verne/`.*

*A **pass** (#4054's `OptimizerPass`) rewrites code by its **transform**. Its **input** is the code before, its **output** the
code after. A **fact** says something about one code's runs, such as "doesn't throw". A **cell** holds a mutable value's fields;
cells are numbered as they are made. The **binding** is the host's code that answers what a run asks: for a new cell, an
address, a foreign call.*

## The problem

```julia
mutable struct C
    x::Int
end

C(1)                # nobody reads this one
r = C(2)
println(r.x)
```

A pass wants to drop `C(1)`, which tells the outside nothing. But every later cell now has another number: `r` was cell 1 and is
cell 0. So the unchanged statements after it run from another state. Are they still right?

Here yes, but not with this line at the end:

```julia
println(Core.bitcast(UInt, ccall(:jl_value_ptr, Ptr{Cvoid}, (Any,), r)))
```

It prints 8589934592 with `C(1)` and 4294967296 without (*ran*).

**So "right by itself" doesn't give "right inside a program".** That needs a claim about two runs, from states that differ in a
known way. `main` has four kinds of such proofs, about 9,400 lines (*read*): the recursion against the machine, versions
renamed, a run after other output, one binding against another. Each has its own relation. Passes add cells and types. This RFC
decides what they share.

## First try one run

If facts about each run alone fix everything that one can see, prove those and compare nothing. The lift for one run (#3925)
carries such facts through calls: this body returns 7 and tells nothing. Compare two runs only where what comes next depends on
answers that nobody can write down beforehand, as around an unknown call `f(x)`.

## Decisions

### 1. A pass is right when it's right from any two related states

Two states are **related** if they hold the same, up to a map from the output's numbers to the input's, and their method bodies
belong together: the same, or rewritten by the pass. A pass on a part of a program is right if, from *any* two related states,
the two runs tell the outside the same and leave related states behind. From one start that's `Passes` (#3908, with the repair
that follows #3928). From any two, a changed statement can stand anywhere among unchanged ones (#3915).

*Any* means any that a program can get to. Two things have to be ruled out:

- **A table that holds one type twice.** A run finds a type by its first entry, so even unchanged code can answer differently
  (`twice-seen`, #3915; *read*).
- **Code that names a cell itself.** A literal in `eval`'s code may be any value, a mutable one too. Julia makes such code:
  after `x = Ref(5); @eval f() = $x`, `f() === x` is `true` (*ran*). The same literal on both sides then means two different
  cells. So **"unchanged" means: the same code with the cells in its literals renamed, or code that names none.** Verne's loader
  makes literals only from source text, constants and modules (`lower/src/linearize.rt:237`, `lower/src/homes.rt:83`; *read*).
  So today the second holds. To be proved again when code can be made from values.

### 2. Four lemmas, and each pass proves only the first

| What | Who proves it | Where |
|---|---|---|
| **The changed statement** does the same from related states | each pass | #3916, #3917, #3919; with cells #4006, #4007 |
| **Unchanged code** does the same: *the walk* through `eval` | once | decision 6 |
| **Calls and loops:** related statements give related calls, at every depth and number of steps | once: the lift for two runs | #3963 |
| **The next statement** is lowered from related states to related code, up to the run that the binary makes | once | #4036, #4040 |

**A pass that keeps every statement at its place needs none of the four.** Its two runs take the same steps, so one theorem
gives `Passes` for the whole program, every method body included (`in-place-passes`, #4358, *proved*). What handlers cover has
to stay, and each place is left alone, or has one silent statement for another whose value nobody reads. The four are for passes
that drop cells or types, or that delete statements.

**And the facts on a body after a pass?** On `main` the `passes` crate stores them in one table for each code (`XCode.facts`,
#4274), and its manager drops each one that the transform doesn't declare preserved (`apply`). A transform that wants to keep one
proves it for that analysis. Two lemmas would spare it that. If the runs are equal at every depth and number of steps, all facts
about runs stay (*proved* for a first pass, outside the build). If they're only related, some stay, such as "doesn't throw", once
decision 3's gap is closed (#4105).

### 3. A run that is cut or never ends counts too

A rule that speaks only of runs that end would let a pass silence `while true; println(1); end`. So the claim has three parts,
as in #3908: where the input ends, the output ends the same way; where the input is cut, the output with enough steps has told
at least as much; and the output never tells more than the input can. **One gap:** if Verne refuses the input, any output
passes. The repair is *proved* outside the build, and chains (#4053). And an endless run may have a map for each cut and none for
all (*toy*).

**Two commands in turn need one thing more.** The rule for parts in turn (#3915) speaks of a second part that ended. If the
second never ends, its map may send an unused number to a cell that the first command dropped. What is missing: **the second
command's new cells go beyond all cells that the input had when it began.** A pass's proof carries that along, as #3963's does
for a loop. Or the finite log gives it, if that names only cells that exist. Both are *proved* on a branch (#4044); the first is
likely shorter.

### 4. One table says who can tell two runs apart

Numbers of cells are invisible until somebody looks. **A change that lets programs see something new adds its row.** The table
in `eval`'s README is the one to keep (#4292), with a program for each row that shows the difference, or a word that there's
none (#4357). Here are the rows that decide something:

| Who looks | A program | What we do |
|---|---|---|
| An address | `UInt(p)` of a pointer to a mutable | decision 5 |
| An integer made a pointer | `Ptr{Int}(k)`, or null plus an address (#4017) | decision 5 |
| `===` | `a === b` | nothing: it holds if different cells go to different cells (#3909) |
| Room for cells, 2^32 of them | a very large program | the input is full first, and no `catch` takes that; then the output is excused (#4053) |
| A binding that answers "out of memory", once #3601 lets a `catch` take it | `try`, allocate, `catch` | the claim speaks of runs in which every cell was granted |
| Depth of calls | endless recursion | no `catch` takes it, but the host sees another ending: a pass that changes the depth says so (#4012) |
| The path of an exception | a dropped `x + 1` moves the statement that threw; an inlined call is missing from the path (*ran*) | since #4273 and #4308 the machine keeps it. `Passes` leaves it out, and no program can read it yet. The pass says so, and a relation between two *machines* needs a map of places (#3825, #4041) |
| Reflection | `code_lowered` | nothing: it is meant to show lowering's own output (#1690, #1711) |
| Which types exist, in which order | a dropped call that made the first `Tuple{Int}` | the map covers types too |
| A host that answers turn by turn | one engine waits for a `println`'s answer, another still prepares the text | passes: nothing, bindings answer at once. Engines: entry 99 of the map |
| A record of keys by turn | a pass drops a silent turn before the program looks | no promise until RFC 14 says whose turns count (#4051) |

### 5. Addresses are numbered in the order in which they're first asked

**Settled** (the maintainer on #3915); the change is #4000. Today an address is made from the cell's number, so one question for
an address, anywhere later, forbids dropping any cell before it. Numbered by first question, the two runs above print the same
(*toy*).

What it costs and keeps:

- **A pass can't drop or move a question for an address,** nor an integer made a pointer. Each now changes the list.
- **The laws hold within a run only.** `SameDigits` and `ResolveAddress` speak of any two states of a binding today, and no such
  numbering can keep that (*toy*, and `AddressLaws` on #3915's branch; *read*).
- **A guessed number keeps its place:** no later cell gets it. Else two pointers made from it could differ, as they do in Verne
  today (#4000; *read*).
- **The list outlives the host,** which the binary makes anew for each command (`cli/verne/src/main.rt:192`; *read*).






### 6. The walk is written once, and a script writes what it can

"Unchanged code does the same" needs a lemma for nearly every function of `eval`. For versions that took 5,482 lines. Types,
cells and `consistent` (#3918: one code from two states that agree on what it reads) need the same walk with another relation.

- **The map is a parameter,** first for types, then for cells. Lemmas use only that different numbers go to different numbers,
  unless they must.
- **A script writes what follows from the definition:** `f` keeps the relation if the functions it calls do. On the four files
  of the walk for versions AnTT accepted 333 of 388 such lemmas, 317 of them with the script's own statement (*ran*, outside the
  build).

- **A new function in `eval` brings its lemma,** as it brings its contract.




### 7. The map grows, and never takes anything back

When a part drops a cell, the map changes for all that follows. The later map

1. agrees with the earlier one on every number that the output's process has, and
2. sends new cells to new cells.

Without the first, old values change their meaning; asked of *all* numbers, it would allow no dropped cell. Without the second,
a dropped cell can come back (all *toy*). For types only the first holds: a type new to the output may be an old one of the
input. We keep **maps**, not sets of pairs: maps give equations, and decision 6 lives on those. Pairs are the way out if a
binding may grant cells in any order (#3669) or a pass changes their order (#4009; *toy*).

### 8. A faster or corrected method is a claim about the calls that a run makes

If each call that the old run makes does the same with the new method, answer, changes and exchanges, the whole run is the same
(*toy*). The condition is about one run, so #3925 can prove it. "The same wherever the old method was right" is **not** enough,
because a program can rely on the mistake:

```julia
x = (1, 2)
z = (x, y) = x
println(z + 0)      # rc2 prints 1. With z == (1, 2), as it should be, it's a MethodError (ran)
```

## What it prepares

Passes need the most, a map of numbers. The others mostly need none; decisions 3 and 4 hold for all.

| Step | What differs, with an example | The relation it needs | What there is |
|---|---|---|---|
| **The stackless machine and other engines** (RFC 02, #921) | `f(n) = n == 0 ? 0 : f(n - 1)`: one engine's nested calls are the other's list of waiting callers | the callers, one by one. Cells and exchanges are equal, so not even a dropped cell is allowed. Engines are compared by whole runs (#3768) | proved on `main` for the two evaluators (`eval/lemmas/Agree.antt`) |
| **Tail calls** (RFC 13, #1690) | the same `f`: many callers against one | the callers without those dropped, and the record of the dropped ones that a backtrace prints (#4041) | the plan of #1697 |
| **Fast code** (RFC 10, #2922) | `x + y` on two `Int64`: one jump against several silent steps | the same state at both ends of the stretch, with the steps counted | proved on #2917's branch, if each jump is right (*read*) |
| **A corrected Julia against plain Julia** | the program of decision 8 | none until the first corrected place that answers differently: up to there the runs are one | the lemma (*toy*). As a test it can be used at once (#4042) |
| **Tasks** (RFC 14, #3022) | one task reads `r.x`, waits, and reads it again; another writes in between | per slice between two waits, decision 1 as it stands: what other tasks do has to leave the states related. So no read may be kept across a wait | small models (RFC 14) |

## What this isn't

- **No logic for any two programs.** Input and output come from one another by a rewrite.
- **No relation that counts steps for each method body.** A method proved apart from its program would need it (entry 85 of the
  map).
- **No claim about threads.**

| Alternative | Why not |
|---|---|
| Each pass proves its whole run itself | each would pay for the walk again |
| No pass may change a cell's number | nothing that allocates could go |



## Steps

The numbers are names. **The order follows the maintainer's** (#3687):

- **Foundation, now:** the relation and its lift (#3915, #3963), without the gap (#4053); #3669; and step 2, which says what the
  relation has to keep.
- **Forward, because it helps to load `Base`:** the same answers at the calls made give the same run (#4039); two ways to write a
  search (#4047); a method that a run never finds changes nothing (#4048).
- **In their turn,** ranked beside the chain that loads `Base`: step 1 and all others. The `passes` crate that they wait for is on
  `main` with its manager (#4054), and has no transform yet. Trials can run at any time.

1. **The smallest pass, for whole programs:** drop an unused builtin on plain bits (#4036). Proved for `Base.+` on two literals
   (#4358). `x + 1` in a user's program is next. It needs what holds *along a run*: that `x` is an `Int64`, and that Main's `+`
   is still Base's.
2. **The table of who looks,** in `eval`'s README, a theorem or a refuting program for each row (#4037). Handed off (#4292, #4357).
3. **The script as a tool** (#4038). Done: its proofs are first drafts.
4. **The walk for types** (#4008).
5. **Across two commands:** a saved field, and a second command that never ends (#4040).
6. **The walk for cells,** which is the run law of #3915, after #4000 and #3669. It opens the dead cell (#4006).

Later, once two passes share lemmas: **a proved checker** for rewrites that nobody has to trust (#4043).

## What the steps measure

| Step | What we measure | Then |
|---|---|---|
| 1 | does a pass without new cells or types need decision 1? | no: replaced in place, its runs take the same steps (*proved*, #4358). Decision 1 is for cells and types, and for deleting |
| 3 | how many lemmas does the script get? | four fifths for versions; for types only functions that read (11 of 12). That walk is by hand, with drafts for those |
| 4, 6 | do types, cells and `consistent` share one walk? | if not, only the way through the statements, with laws of their own for `typeof`, `===` and `new` |
| 5 | is a rule for two commands shorter than a direct proof? | not yet: 315 lines against 242. Direct proofs, and the rule again with a third example |
