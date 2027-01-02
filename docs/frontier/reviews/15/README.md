# RFC 15's research map: every use of a proof about two runs that we want to look at

*31 December 2026, against `main` at `0ec2cc4796`. This page belongs to [RFC 15](../../rfcs/15-two-runs.md). The RFC decides a
few things and starts small. This page keeps the whole field, so that nothing gets lost while we start small. It decides
nothing. The epic #4035 has a box for each entry, and says what would make us take it up.*

**Start with [what we do with it](USES.md):** the uses in order, what the first trials showed, and what to build next.

## How to read it

Two runs are **related** if they hold the same, up to a map from the output's numbers to the input's. A **pass** rewrites a
program: its **input** is the code before, its **output** the code after. The **binding** is the host's code that answers what a
run asks. A **cell** holds a mutable value's fields.

| Word | Means |
|---|---|
| **exists** | on `main` or on a branch, proved there |
| **first steps** | a part is proved, or proved for a small language, or seen on a program |
| **to evaluate** | an idea with a first experiment, and nothing more |

*Proved*, *ran*, *read* and *toy* mean the same as in the RFC. Lines without such a word are our own thinking.

**What we do with results.** Each experiment here measures something. A result that goes against an idea doesn't end it: it says
which form of the idea is left, and that goes into the entry. What's missing is named, too: the claim is false, a premise is
missing, there's no evidence yet, too few programs are covered, it costs too much, or somebody has to choose.

An entry's number is its name and doesn't change: entries that came later have higher ones, wherever they stand.

Julia programs use these two:

```julia
mutable struct C
    x::Int
end
f(n) = n == 0 ? 0 : f(n - 1)
```

| Part | Entries |
|---|---|
| [A. The claim](#a-the-claim) | 1–9 |
| [B. Cells, types, versions, addresses](#b-cells-types-versions-addresses) | 10–21, 102, 103 |
| [C. Passes](#c-passes) | 22–29, 106, 109 |
| [D. The machine and other engines](#d-the-machine-and-other-engines) | 30–37, 99 |
| [E. Fast code, known inputs, and proposals that nobody has to trust](#e-fast-code-known-inputs-and-proposals-that-nobody-has-to-trust) | 38–45, 104 |
| [F. Methods, `Base`, and functions we don't know](#f-methods-base-and-functions-we-dont-know) | 46–52 |
| [G. Reuse after a change](#g-reuse-after-a-change) | 53–56, 107 |
| [H. A laboratory for differences](#h-a-laboratory-for-differences) | 57–61, 101 |
| [I. Bindings](#i-bindings) | 62–67 |
| [J. Numbers](#j-numbers) | 68–71, 108 |
| [K. Tasks](#k-tasks) | 72–78, 100 |
| [L. The walk and the tools](#l-the-walk-and-the-tools) | 79–84, 105 |
| [M. Theory that we may need](#m-theory-that-we-may-need) | 85–93 |
| [N. Further uses](#n-further-uses) | 94–98 |
| [What isn't first, and why](#what-isnt-first-and-why) | |
| [What others have done](#what-others-have-done) | |

## A. The claim

### 1. When two proofs about one run are enough — *first steps*

- **Gives.** The cheapest proof of all: no pairs, no maps.
- **Statement.** If both runs return `g(d)` for the same `d`, and both leave everything else as it was, they are the same. More
  generally: two facts about one run each are enough if together they fix what an observer sees.
- **There is.** The lift for one run (#3925). `computed-ahead` and `folded-anywhere` (#3942) go one step further: they carry one
  finished run to other limits, and to another binding if it asked for nothing (*read*).
- **Not known.** How often it's enough. It isn't as soon as what comes next depends on an answer that we can't write down before
  the run: an unknown `p(x)`, or a cell's number. "Neither throws" on both sides doesn't tell a 1 from a 2.
- **A trick between the two.** Keep the first run as a fixed value inside the proof about the second. That needs no new
  machinery, but the proof looks at the first run's code twice.
- **Also.** The claim about the end has to know both starts: how much a record grew can be compared when the records before it
  differ. For simple uses a thin form of #3925's lift will do, with one fact that is the same for all bodies.
- **Smallest experiment.** The pass of #4036, once with two such facts and once with the relation. Count the lines.
- **Depends on.** #3925.

### 2. Several kinds of "the same", each with its own name — *first steps*

- **Gives.** Nobody uses a weak claim where a strong one is needed.
- **The kinds we have met.**

| Kind | May differ | Who needs it |
|---|---|---|
| **equal** | nothing that a binding or a next command can see | engines, fast code |
| **a pass** | cells and types that are gone, and so all later numbers | passes |
| **one part in a program** | the same, but from *any* two related states | passes on one statement |
| **good enough for this caller** | whatever the caller doesn't ask about | contracts of methods (46) |

- **Not known.** Whether "good enough for this caller" needs the walk at all. A caller that needs only "some match" stays right
  when `findfirst` gives 2 for 1, and yet the two runs aren't the same.
- **Smallest experiment.** Three lemmas that go from the stronger to the weaker kind, and one program for each step back that
  doesn't hold.
- **Depends on.** #3908, #3915.

### 3. What an observer can see, in order — *first steps*

- **Gives.** A pass names what the rest of the program may look at, and one table says which passes are then right. The table of
  the RFC's decision 4 is its first column.
- **Example.** Plain results < fields of cells < `===`. Beside them: addresses, what the binding is asked, the next command.
  Some of these can't be compared: a program may look at addresses and never use `===`.
- **Relation.** One for each level; a higher level has fewer related pairs.
- **Not known.** Whether the levels stay few. If each pass needs a level of its own, a list of conditions is simpler.
- **A file after a failed write.** With room for four bytes, `println("abcdefgh")` throws. The file holds `abcd`, and our record
  says that nothing was written (*ran*; #4102).
- **The table is written** for `eval`'s README, with a program as a test where there is one (#4037). It has a row that the RFC's
  doesn't: a binding that repeats the version it's asked about shows version numbers. Under one that answers with ranks, related
  runs stay alike, given its premises (*read*). Four rows have no argument yet: the order in which types are made, answers turn
  by turn (99), reflection, and passes that change the depth or a backtrace.
- **Proposed.** One rule that keeps the table short: a number in an answer that depends on a cell or on a version is always the
  binding's (#3972).
- **Smallest experiment.** Give three levels to the statements of a body without calls, and let a function say which level the
  rest of the body needs. Compare what it allows with entry 29's answer.
- **Result** (*toy*, 268 declarations, and 4,736 states tried). The levels aren't a line. Reading fields and `===` can't be
  compared; reading and *writing* fields gives `===`: with `y.n = 0; x.n = 1; y.n` one tells whether `x` and `y` are one cell. A
  question for an address gives `===`, and more once a number can be made a pointer. A foreign answer, room, depth, a backtrace
  and a global each stand alone. So it's a set of things that one can look at, and not a level.
- **Depends on.** #4037.

### 4. What may stand around a replaced part — *first steps*

- **Gives.** The step from "this statement is right" to "this statement is right here".
- **Example.** The part `C(1)` against the part `C(2)`: from outside, both make one cell and tell the same. With `.x` after it
  the one gives 1 and the other 2.
- **There is.** A rule for two parts in turn, and one for a single changed statement with unchanged code on both sides, for runs
  that end (#3915). Calls and loops (#3963).
- **What a proof about a part consists of.** The start gives the relation. It holds at every place where the two are compared.
  Each way out keeps it. Each question to the binding has its partner, or may go. And the map grows by the rules of decision 7.
- **Not known.** The other ways in and out of a part: a jump into it, a throw out of it into a handler that stands around it, a
  return to a waiting caller, a cut in the middle of it.
- **Smallest experiment.** One part with two exits, one of them a throw that a handler outside catches. Prove it once with both
  exits in the claim, and count what the second exit cost.
- **Depends on.** #3915, #3963.

### 5. One pass after another — *first steps*

- **Gives.** A list of passes is right if each one is.
- **Example.** `C(1); r = C(2); C(3); r.x`. One pass drops the first cell, another the third.
- **Relation.** The maps follow one another. What the second pass dropped has to come from a cell that the first one kept.
- **There is.** `Passes` can be chained (#3908; *read*). In a small machine two proofs chain where one side may also move alone
  for a while: the second takes up just the cut of the middle run that the first one found (*toy*).
- **Where it can go wrong.** The two proofs look at the middle run with different eyes: one leaves a question out of the
  comparison that the other still counts. The view of the middle run has to be chosen once.
- **Not known.** Conditions of the middle program. "Every cell was granted" is known for the input. For the middle program it
  has to follow, because that one asks for fewer cells. A binding that remembers the count could answer differently.
- **Also.** In the toy, a pass that erases a fixed set of cells chains at no cost. Try this first.
- **Smallest experiment.** The two passes of the example, chained, with a binding that grants only two cells.
- **Depends on.** #3908's second round.

### 6. Limits, and what an output may be ahead with — *first steps*

- **Gives.** A clear answer when somebody stops a program after a fixed number of steps, or it runs into a refusal.
- **Example.** The input does one more silent step before `println(1)`. Cut there, the output has printed and the input hasn't.
- **There is.** The three parts of the claim allow it: the output may be ahead, but never beyond what the input can tell with
  more steps. RFC 01 has a limit end the run where no program sees it (#3118).
- **What may be missing in the output's record.** Walk along both records. Two entries fit, or the input has a *granted*
  question for a cell that was dropped. Nothing else may be passed over: no text that was told, and no refusal.
- **Limits of two parts in turn.** Count what each part really used. What is left over can differ on the two sides, so the
  second part's claim has to hold for any rest. The second part also starts from the binding as the first one left it, never
  from a fresh one. And with a higher limit the first command has to end at the same place as before.
- **A refused input.** On #3908's branch any output passes for it. **A repair is proved** beside the branch's claim (outside the
  build; #4053). A refused input has a refused output, and the two whole logs fit. Only a full heap excuses more. An output that
  overflows the stack needs an input that gets to a limit at the same depth (19). It chains. It refuses the programs of #4053 and
  the silent loop of #4012, and an unneeded call may still go. Calls, loops and parts in turn carry it, so far with the strict
  rule for depth, and for parts only where the output's prefix has its match.
- **A full heap can't be read off the ending,** and not off the number of cells either: another statement that Verne doesn't
  support can stop there, too. The proof looks at the question that was waiting.
- **Not known.** Whether a user who sets a limit wants the same output at the same limit. Then it's another claim: the output
  uses no more steps *and* tells the same at each limit.
- **Smallest experiment.** State the stricter claim, and see which of our passes already meet it.
- **Depends on.** #3118, #3908.

### 7. Runs that never end — *to evaluate*

- **Gives.** A pass can't turn a program that hangs into one that ends, or the other way round, without saying so.
- **Example.** `while true; end; 7` against `7`. Up to any number of steps the first tells nothing. A rule that only compares
  what was told can't refuse this.
- **The other way round.** `while true; end; println(1)`. Without the loop the output prints what the input never does. So a
  call may be dropped only if it's proved that it ends. #3917 left that open; the third part of decision 3 answers it wherever
  something is told afterwards.
- **Three claims, to be named apart.** The output ends wherever the input does. It runs for ever wherever the input does. The
  part that goes would have ended.
- **There is.** When a body ends (#3942). That output appears only if the input gets there (the third part of the claim). For a
  program that prints for ever: silent steps may be added or left out between two prints, if they are finitely many, and no
  silent loop can stand for it (*toy*).
- **Not known.** Whether #3908 refuses this example: its rule speaks of what is told, and an ending tells nothing.
- **Result: there may be no one map for the endless run** (*toy*). The input makes a cell and prints in each round; the output
  only prints. After n rounds "k goes to k + n" fits. Any fixed map sends the output's first number to some cell of the input,
  and that one then can't be dropped any more. With pairs (20) there's one for all: the empty set.
- **Smallest experiment.** The example, against #3908's definition. If it passes, write down the missing half: "the output ends
  only if the input does".
- **Depends on.** #3908, #3942.

### 8. What a run costs, compared too — *to evaluate*

- **Gives.** "This pass makes nothing slower", proved: no more steps, no deeper calls, no more cells.
- **Example.** Dropping `C(1)` saves a cell and a step. Turning `f`'s calls into tail calls saves callers and no steps.
- **Relation.** The one we have, with a number carried along on each side.
- **There is.** The same steps at both ends of a stretch of fast code (#2917). The depth at which a run stops, for tail calls
  (#1697).
- **Not known.** A cost that's paid early and used late, such as a vector that doubles its room. And steps of the evaluator
  aren't time. Four things have to stay apart: steps, depth, cells, seconds.
- **Smallest experiment.** For #4036's pass: the output's steps ≤ the input's, at every point of the run.
- **Depends on.** #4036.

### 9. The logs of two commands, joined, when the second is cut — *first steps*

- **Gives.** Decision 3 for more than one command. Each command has its own proof with its own map. Together they need one map.
- **Example.** The first command drops a cell. The second makes one and then prints for ever.
- **What's missing.** The second command's map may send a number that nobody used yet to the dropped cell. Then it fits its own
  log and not the first one's.
- **Two ways.** The step proof carries along "new cells go beyond all that the input had", as #3963 does inside one loop
  (*read*). Or the joined map is found afterwards from the finite log: keep what's used, and move the rest up.
- **Result: both ways are proved** over the evaluator (#4044). The rule needs one inequality: the output's next cell goes at
  least to where the input's next cell will be. A step proof that has it at hand gives it directly; for #3963's loop that's 25
  to 45 lines, by our guess. To find it in the log takes 54 to 83 lines, once for all passes. If a log may name cells that don't
  exist, two logs can each fit a map and have no common one.
- **What the log has to give for that.** Until the output makes its first new cell, it names only cells that exist. If it makes
  one, the input's new cells are really new. That the logs of real runs have both isn't proved (a follow-up of #4044).
- **Two whole commands, proved in two ways.** The first drops an unused cell and answers 7, the second prints 8 once and then 7
  for ever (#4040, part 2). The cut may fall anywhere. To compute both logs and join them takes 242 lines. By a rule for any two
  commands it's 315, and about 430 once for the rule. So single pairs get direct proofs for now, and the rule is tried again
  with a third example.
- **The rule covers more,** all of it proved: a lost 8 is noticed, a write may fail, a first command may throw.
- **The way back needs the way there.** "The output ended, so the input ended" gives no related states. So one takes the input's
  end, goes forward from it, and plays both first commands again with the larger limits. That they do the same again is true of
  every program under every binding, by #3963's lemma on more depth and more steps (proved outside the build). The second
  command's proof has to allow the depth that the first one needed.
- **To check a join, one number for each dropped cell is enough** (*toy*): the place i with f(i−1) < h < f(i). Then no number of
  the output goes to h, now or later. That's two looks at the map instead of a proof about all numbers.
- **Also.** A map made from a finished record is good for that record. It mustn't be used to go on with the run.
- **Smallest experiment.** #4044 for the lemma, #4040 for two fixed commands.
- **Depends on.** #3915, #3963.

## B. Cells, types, versions, addresses

### 10. A map that grows and takes nothing back — *first steps*

- **Gives.** What was matched before a change stays matched after it.
- **Example.** `r = C(1); C(2); s = C(3)`: 0 goes to 0, then 1 is dropped, then the output's 1 goes to 2.
- **There is.** The two rules of the RFC's decision 7, both needed (*toy*), and the second one on #3915's branch
  (`Leaves.apart`; *read*). A way to fill the map up: below the output's count as matched, above it moved by the difference of
  the counts (*toy*).
- **What has to be carried along.** Everything already known to be related: values, exceptions, the record, the binding's state.
  Also a cell in a tuple in a cell. One lemma for each.
- **And a premise.** The state names only cells that exist. Else a field may hold cell 5 while there are 5 cells, 0 to 4:
  harmless today, and with the next new cell it's a reference to a stranger. That a run keeps it so is open:
  `eval.heap-map-extra` leaves it out (*read*), and entry 9 needs it, too.
- **For the binding.** Ask for a relation that holds under every later map, from the start, and show it for the stock binding.
- **Not known.** A binding that remembers numbers of cells that are long dead. Then "every number that the process has" isn't
  enough; it has to be "or that the binding was told".
- **Also.** Two counters that only rise can stand in for a set of all matched cells. A map with a gap inside, given only for
  some numbers, can't always be filled up in order. Start with all numbers below a count.
- **Smallest experiment.** A binding that keeps the last cell it was shown and answers with it later. Prove that #3915's rule
  covers it, or add the clause.
- **Depends on.** #3915.

### 11. The dead cell, for whole programs — *first steps*

- **Gives.** #4006, and the example that the RFC opens with.
- **There is.** Reading, writing and making cells under a map (#3915), a dead cell dropped in each round of an endless loop
  (#3963; both *read*).
- **Not known.** Whether all of `eval`'s walk goes through for cells. Reads and writes look at the number.
- **From the dropped statement to the rest.** The rule for related states begins only after a small proof of its own: the slot
  of the dropped result differs, and nobody reads it any more; the open handlers, and the place where the next result goes, are
  the same; the types are the same up to their map; the records differ by one granted cell.
- **Which cells are matched.** At first all cells of the output, dead ones too, and exactly one of the input is left over. To
  match only what can still be reached would allow more passes, and needs entry 21 first.
- **Shapes to cover.** Two names for one cell. A field that has no value yet. A cell in a tuple in a cell. A cell that an
  exception carries. Cells that point at each other in a circle: values are compared by number, and each cell's contents once. A
  constructor of the user's own that prints, throws, or puts its cell into a global. A call whose answer nobody reads, but which
  left the cell in a global.
- **Smallest experiment.** `C(1); r = C(2); r.x`, with the real `eval` and nothing proved by running it.
- **Depends on.** #4000, #3669, #4038, #4008.

### 12. Types made in another order — *first steps*

- **Gives.** A pass may drop a call that made the first `Tuple{Int}`.
- **Example.** The input makes `A`, then `B`, then finds `A` again. The output makes `B` first and then `A`. The map swaps them,
  so it doesn't keep any order.
- **No map that's fixed beforehand will do** (*proved* over the evaluator's `define_defs`, outside the build). The output's
  table holds the signature of `f()` already, the input's doesn't. If the program now defines `f()`, its signature has number 1
  on both sides; if it defines `f(x)`, 1 in the input and 2 in the output. So the map can only be chosen once the call is known:
  it grows (decision 7).
- **With a map that grows it's proved** for `define_defs` (outside the build). The two tables match and hold no type twice, the
  arguments match, and each side has room for two more types. Then the tables match afterwards, both sides agree on whether it
  worked, and no old pair is lost.
- **What the map has to keep,** besides sending different numbers to different ones:
  - no table holds a type twice (13);
  - `Nothing` keeps its number. `convert` to `Union{Nothing, T}` compares with it, and with two numbers exchanged it goes to `T`
    in one process and stays at the union in the other. `Passes` has this already: its first map changes nothing that the
    program's start holds, and each later one agrees with it there (*proved*, outside the build);
  - plain concrete declarations keep their order, since `<:` goes through them to answer no (that it's needed is *proved*, see
    #4008; that a pass keeps it isn't).
- **Three ways.** Allow only calls that make no new type. Or make the dropped types anyway. Or carry a map.
- **Not known.** Whether a run keeps these premises from its start through many definitions, and what a call finds in the two
  new tables. How often the first way would do in real programs. What the walk through subtyping costs. Whether a longer table
  can make a search give up that succeeded before. A map of types says nothing about size: a number may fit into its machine
  word in one run and not in the other, and a longer table is searched longer. One test at the limit of the word.
- **Smallest experiment.** Count, over the conformance programs, how many calls that could be folded make a type that wasn't
  there.
- **Depends on.** #4008, which is this entry.

### 13. One type twice in a table — *first steps*

- **Gives.** A true premise. Without it unchanged code isn't even related to itself.
- **Example.** A table with `Tuple{Int}` at 5 and at 9. A search finds 5; a value made elsewhere has 9.
- **There is.** The example is on #3915's branch (`twice-seen`; *read*).
- **Not known.** Where the proof lives that Verne's tables never hold one type twice, and whether it says *the same type* or
  only *the same entry*. Two equal types that are written differently would count as two.
- **And how two types are recognized as the same one.** By declaration, parameters and module. Not by number, and not by what
  they print, since two modules can each have a `C`. Types that name each other in their fields are matched as declarations
  first, and field by field afterwards. The built-in types keep their numbers. Code that changes an entry of the table stays out
  at first.
- **Smallest experiment.** State it for the table at the start of a run, and show that adding a type keeps it.
- **Depends on.** #4008.

### 14. Versions — *exists*

- **Gives.** Renaming the numbers of versions changes nothing (#3540). It's our only finished walk.
- **Relation.** A map that keeps the order.
- **Not known.** What a program that asks for its version may do with the number. A pass that drops a method definition moves
  versions, and no pass does that yet.
- **Smallest experiment.** None needed now. Entry 80 uses this walk as its test.

### 15. Places in the code — *first steps*

- **Gives.** A pass that deletes statements and doesn't only blank them. Then every later jump, result number and handler moves.
- **Example.** `try` in statement 4 with its handler in statement 9. Delete statement 6.
- **Relation.** A partial map of places, one of local slots, one of results.
- **There is.** Passes may put a statement that does nothing in the place of the old one. That needs no map.
- **Not known.** Whether deleting is worth it. It would save steps, and the walk would get one more map.
- **Smallest experiment.** One proved function that closes gaps in a body: afterwards every jump lands where it did.
- **Depends on.** #1695.

### 16. Code that names a cell — *first steps*

- **Gives.** The definition of "unchanged".
- **Example.** `x = Ref(5); @eval f() = $x`. Then `f() === x` is `true` in Julia (*ran*).
- **There is.** Verne's loader makes no such literal (*read*). A literal cell 0 on both sides reads 11 in one run and 29 in the
  other (*toy*).
- **Not known.** What changes when `eval` of an expression with a value in it is built. Then literals have to be renamed, and
  the table of methods holds cells.
- **Smallest experiment.** #4040, part 1.

### 17. Addresses in first-asked order — *first steps*

- **Gives.** Cells that nobody asked about can go.
- **There is.** The decision (#3915), a model with its laws in one run (#3915's branch), and #4000 for the change.
- **What #4000 settled.** Two addresses asked in the other order swap their numbers, so a pass keeps such questions in their
  order. The binding is asked for the cell only, and `eval` adds the offset. A pointer made from an address and back is the same
  cell for the rest of the run. **A number that a program guessed keeps its place empty for good:**

  ```julia
  a = Core.Intrinsics.bitcast(Ptr{Int64}, 0x0000000100000000)
  r = C(1)
  b = Core.Intrinsics.bitcast(Ptr{Int64}, 0x0000000100000000)
  println(a === b)      # Julia: true. Verne today: false (#4000)
  ```

- **Not known.** Whether the command line's binding answers all other calls without looking at a cell's number. And what an
  offset larger than a place does: from 2^32 on it lies in the next cell's.
- **Until then.** A question about a cell that's older than the dropped one is harmless today, and a finer rule could allow it.
- **The other ways that were on the table.** Leave it, and drop a cell only where nothing later asks. Drop it only in a file
  that runs as a whole (37). Or say that a pass may *change* addresses, since two runs of Julia differ there too: then the claim
  becomes "for each binding of the output there is one for the input", questions can be dropped, and a test can't compare the
  printed bytes any more. Holes are entry 18.
- **One list for a file and all that it includes,** there and back: `include` changes the file, and the addresses go on.
- **Two more ways.** A regime in which no program makes a pointer from a number. Then a cell whose address nobody has can't be
  found. Julia allows it, so this would be a mode and not the language.
- **Until #4000, a finer check** for one given number `k`. It means the same on both sides if its region lies before the dropped
  cell's, or past the last cell of the input. The second half is good only until the next cell is made.
- **Comparing two lists of addresses** (*toy*). Asking for each pair of cells, from the start each time, isn't enough once a
  guessed number keeps a place: after a guess of 3 × 2^32, three cells get places 1, 2, 4 and not 1, 2, 3, and each pair still
  agrees. One question for each cell, in one sweep, decides all later questions, if both lists already know the same cells.
  Where it isn't known which names mean one cell: each name alone from the start and one sweep told as many starts apart as all
  orders together, for all 12,672 that were tried (*ran*, not proved).
- **Smallest experiment.** #4000's own.

### 18. Holes in the numbering — *first steps*

- **Gives.** The way out if #4000 doesn't work: a dropped cell uses up its number and nothing else. No number changes, so no
  walk for cells is needed at all.
- **There is.** *Toy*: with holes even an address stays the same (`asks-same`).
- **Not known.** Whether the binding can be asked to skip a number. It's a new question or an extra word in the old one, so the
  log changes too. The place in memory is saved, the count toward 2^32 isn't.
- **Smallest experiment.** The dead cell of entry 11 with a hole. Count the lines against #3915's.
- **Depends on.** A binding that knows holes.

### 19. Room, and running out of it — *first steps*

- **Gives.** A claim that is also right for a program that fills the heap.
- **Three limits.** At 2^32 cells the evaluator refuses, before the binding is asked. The last cell below that gets no usable
  address today. The stock binding's own count ends at 2^64 − 1 (*read*).
- **The direction matters.** In a pass the input has more cells, so the input is full first. What the output does from there on
  is excused. From the shorter run to the longer one, as `consistent` may need it, somebody has to show that there's still room.
- **Which limit comes first** (*proved*, outside the build). The heap is full. Next come an unused cell and a call, and no more
  calls are allowed. The input stops for room; without the cell, the output overflows the stack. "Where the output overflows,
  the input does" would refuse this harmless pass. **We take the weaker rule: the input overflows or is full, at the same
  depth.** Where the input has room, the weaker rule gives the strict one. It chains, too, and still refuses the silent loop of
  #4012.
- **A record doesn't show room.** At the limit the evaluator refuses *before* it asks. A record in which each cell was granted
  says nothing about the next one. Whoever needs room says it in numbers: from `m` cells, `k` more fit if `m + k ≤ 2^32`.
- **And `k` isn't the number of steps left.** Each callee gets a budget of its own, so the bound has to come from the code (29).
- **And a binding that says no.** After #3601 an allocation that isn't granted throws, and a program can catch it. We exclude
  it: the claim speaks of runs in which every cell was granted.
- **Not known.** Whether a claim that allows refusals is worth its price: the output may then succeed where the input threw.
- **Smallest experiment.** The two runs at the last free cell, by a proof about all counts and not by making 2^32 cells.
- **Depends on.** #3601.

### 20. Pairs instead of maps — *first steps*

- **Gives.** Freedom in how cells are numbered: a binding may grant any new number (#3669), and a pass may exchange two `new`s.
- **Relation.** A set of matched pairs, each number at most once on each side. New pairs are added when both runs make a cell.
- **For an endless run it may be the only way:** there's a program for which every cut has a map and all cuts together have none
  (7).
- **There is.** *Toy*: one relation of pairs covers a deleted statement, a kept one, and two `new`s that change places.
- **Each side with a map of its own** (*toy*, for lists of questions). One run asks about the cells 1 and 3, another about 2 and
  3. No map that keeps the order leads from one to the other, and yet both lead to 2 and 4. "Both can be brought to one list" is
  an equivalence, the smallest that contains those maps. It's for two programs where neither is the input (97), and it still
  gives equations.
- **Two `new`s that change places** need pairs, or another map: today's map of cells keeps the order (`Shift` on #3915's branch;
  *read*).
- **Not known.** The price in the walk. A map gives an equation, `value of the output, renamed = value of the input`, and
  `grind` lives on those. With pairs each lemma is a relation. `apart` changes its meaning too: a later number needn't be
  larger.
- **Worth counting now.** How many functions in `eval` use a cell's number as a place in a list. #3669 has to change each of
  them.
- **Smallest experiment.** The script's ten hardest lemmas, once with a map and once with pairs. Count what AnTT accepts.
- **Depends on.** #4038. It's #4045, and it has to be answered before the walk for cells, which comes after #3669.

### 21. Finding every root; moving and collecting cells — *first steps*

- **Gives.** A collector, or a heap that moves its cells, proved invisible.
- **Statement.** Whatever a run can still read hangs on a finite list of roots: slots, results, waiting callers, globals,
  exceptions being handled, a question that hasn't been answered, values that the binding holds.
- **Relation.** Moving changes only the place behind a number, and the number stays. Collecting removes cells that no root
  reaches. That differs from a pass: no question to the binding goes away.
- **Result** (*toy*, 276 declarations). Moving and dropping are one relation on the cells that can be reached; they differ only
  when the next cell is made. The list of roots is exact, and each reachable cell is loaded by some program, so no smaller list
  would do for all programs.
- **The binding is a root, too.** Under #3915's laws any cell whose address was once given out can be named again later, by a
  number. So the binding has to say which old cells it can still return. A guessed number that hit nothing holds no cell, and
  yet it has to be kept: it moves the next address.
- **Two lengths.** How many numbers were given out, and how many cells are stored. Today one length does both jobs: it gives the
  next number, the limit, and the check of a number that came back. With the second in place of the first a good pointer is
  refused.
- **There is.** RFC 03 (#945) keeps the collector out of the meaning, and since #2881 it belongs behind the binding. #1638 asks
  for the roots of both evaluators. RFC 02's second version lists what a next move can reach (#3768).
- **Not known.** Whether a pointer made from a number reaches a cell that no root does. If a program can guess its way to a
  cell, "unreachable" isn't enough. And a collector makes room, so a program that ran out of memory may now succeed.
- **Smallest experiment.** A function that lists the roots of a state, and a proof that a run gives the same if every cell
  outside its reach is overwritten.
- **Depends on.** #1638, #4000.

### 102. Every place where a cell's number becomes a plain number — *to evaluate*

- **Gives.** The proof that the table of who can tell (#4037) has no row missing.
- **Statement.** Each function of `eval` that is given a cell's number either gives related results for related numbers, or it's
  on a short list, and each item of the list has its row.
- **Where to look.** Printing and error messages, hashes, comparing by order, bytes in a buffer, reflection, a state written to
  a file (98), what a question to the binding contains.
- **A first list** (*read*, by searching). The digits of an address. The bare number in a question for an address, and in a
  buffer that goes to the host. The hash of a value that holds a cell, which no program gets to see today. A number that `eval`
  uses only to compare pointers.
- **Printing a pointer** shows no address yet: for a live cell `println(p)` gives `Ptr{Nothing}(0x0000000000000000)`, though `p`
  isn't null (*ran*). Julia prints the address. Once Verne does, it's a question for an address like any other (#4000).
- **Where it can go wrong.** A field that holds a natural number doesn't say whether it's a cell, a type, a version or a count.
  Searching the source finds candidates and never shows that there are no others. That takes a proof by cases, one for each kind
  of value and statement.
- **Smallest experiment.** In a copy of the specs, give cells' numbers a type of their own with one field. What AnTT refuses is
  the list.
- **Depends on.** #4037, #4038.

### 103. Cells through a few laws, not through places in a list — *to evaluate*

- **Gives.** The walk for cells stays when #3669 changes how cells are stored.
- **Statement.** Four laws: a read finds the last write; a write leaves all other cells alone; a new cell differs from all that
  exist; making it changes none of them. The walk uses these and nothing about lists.
- **There is.** Today a cell's number is its place in the list, and `grant` refuses every other number (*read*).
- **Not known.** What `grind` loses when it may no longer unfold the definitions.
- **Smallest experiment.** Three lemmas of #3915's branch, about a read, a write and a new cell, from the laws alone. Then two
  instances: today's list, and slots.
- **Depends on.** #3915, #3669. Entry 20 is the other half: how two runs' cells are matched.

## C. Passes

### 22. An unused builtin on plain bits — *first steps*

- **Gives.** The first pass proved for every program, from parts that exist one by one.
- **Example.** `x + 1` on two `Int64`, with nobody reading it.
- **Result** (*proved* for every program, process, list of method bodies and host, #4358). In the main code and every body, each
  `Base.+` on two literal `Int64`, literal and `isdefined` whose value no statement of the body reads becomes `nothing`,
  wherever it stands. The two runs take the same steps, and differ only in what the frames hold at places that nobody reads. So
  `Passes` follows with the map that changes nothing, and neither decision 1 nor #3963's lift was needed.
- **For the next such pass:** `in-place-passes` takes any edit that keeps the number of statements. It fits the manager's
  `apply`, which may drop any facts, and it gives the program from the rewritten bodies, which `docs/design/phase-reification.md`
  leaves to "a direct simulation per transform or E6c".
- **What it leaves out.**
  - **A user's `x + 1`.** Lowering writes `Main.+`, and a program may bind that to a function that prints (*ran*). And a slot may
    hold anything. So the statement is silent only from the states that a run reaches. The theorem needs a premise that every
    step keeps, and an analysis that supplies it. The effect marks on `main` speak of whole bodies, not of one statement.
  - **Really deleting the statement:** then steps and places move, and jumps, handlers and the paths of exceptions with them.
  - **Chains:** a sum that only a dropped sum reads goes in a second round.
- **Refuted on the way:** dropping `div(1, 0)`, and dropping `41 + 1` before a branch where one arm reads it. The rewrite keeps
  both, and the proof fails if it doesn't.
- **Smallest experiment.** The premise along a run, for a slot that only ever gets an `Int64` (#4036).

### 23. A handler around code that can't throw — *to evaluate*

- **Gives.** #3916: `try; 7; catch; 8; end` becomes `7`.
- **Relation.** One run has a handler that the other hasn't, over exactly this stretch. Nothing else differs.
- **Counterexample to keep.** `try; error("no"); catch; 7; end`. As a whole it never throws, and yet the handler is needed. What
  counts is that *nothing in the region reaches this handler*.
- **Not known.** What happens to the exception that's being handled around it, once exceptions know where they came from
  (#3825).
- **Smallest experiment.** The example, from a proof about one run that the region doesn't throw (#3925), with a cut in the
  region.
- **Depends on.** #3925, #3963, #1695.

### 24. A computed answer carried to another start — *to evaluate*

- **Gives.** #3919: `f(41)` is replaced by 42 wherever `f` is called with 41. And #4007, where the call made a cell.
- **Example.** `f(x) = x + 1` in two sessions with other globals, other cells and other output so far.
- **Relation.** Two starts that agree on what the call reads. The answer is carried over, and **the state isn't**: whoever puts
  the old run's state in place of the new one takes back everything that happened since.
- **Counterexamples to keep.** `bump() = (n[] += 1; 7)` gives 7 each time, but a count is lost. `make() = C(1)`:
  `make() === make()` is false, and with one stored cell it would be true. `g() = box.x` after `box.x = 5`.
- **If the answer is a cell,** there are three ways: make a new one at each place; prove that nobody there can tell; or carry
  only plain values. The third one first.
- **Three claims, and none gives another.** The state grew in the way that the stored run says. The stored answer matches the
  one that the call would give. The answer may stand at this place in this program.
- **There is.** `computed-ahead` for the same start (#3942). `consistent` as a plan (#3918).
- **What a stored answer may have read** (*ran*: 20 small programs, on both builds). The arguments; a field, also through
  another name; a global; the layout of a type (two types with one name have sizes 1 and 8); which method, two calls down; that
  there was *no* method; the own version and the newest one; what the host said; the limits. Neither a field nor a global moves
  the version when it changes.
- **A trace that nobody looks for.** The first look at a new tuple type puts it into the table. Without that call the next type
  gets another number. A guess from reading the code: a foreign call may be shown that number, so such a call isn't "without a
  trace". It's a test for #3919.
- **Not known.** What counts as "reads": methods found, globals, fields, types made on the way. For each there's a change that
  has to make the stored answer invalid (53).
- **Smallest experiment.** One call, two real starts that differ in a global that it doesn't read and in the number of cells,
  and one start where a global that it does read has changed. The last one has to be refused.
- **Depends on.** #3918, #3952.

### 25. The same call twice — *to evaluate*

- **Gives.** `f(x) + f(x)` computes `f(x)` once; a call in a loop that gives the same each time moves out of it.
- **Relation.** The second call starts from what the first one left. So the claim is about the *same* run at two points, and
  then about two runs.
- **Counterexamples to keep.** A function that counts its calls. One that throws only the second time. A loop with no round at
  all: moved out, the call happens where it didn't.
- **Not known.** Whether "effect-free and consistent" (#3911, #3918) gives it directly. It should.
- **Smallest experiment.** From these two facts, a proof that the second call can go. Then the loop, which needs "at least one
  round", or a call that can't throw and ends.
- **Depends on.** #3911, #3918.

### 26. Inlining — *first steps*

- **Gives.** #1711: the body in the place of the call.
- **Relation.** One run has a waiting caller more, over exactly this stretch. Cells and exchanges are the same, if the body is
  copied as it is.
- **Two callers in one frame** need two records of dropped callers. With room for one place each, a call dropped inside the
  inlined body and one dropped outside need one each; one shared record loses the older (*toy*).
- **Known:** the inlined callee is missing from the path that a caught exception leaves in the machine (*ran*, #4357).
- **Not known.** What a backtrace shows, which version the body sees, what a type parameter of the method becomes, how the depth
  counts. A return in the body becomes a jump, and a handler in it has to be closed there.
- **Smallest experiment.** A body without calls and with one `return` put into one caller: the same end state, with the caller's
  extra frame in the relation (#4041).
- **Depends on.** #4041, #1711.

### 27. Two cells that change places — *first steps*

- **Gives.** #4009: statements that don't touch each other change places.
- **Example.** `a = C(1); b = C(2)` against `b = C(2); a = C(1)`.
- **Relation.** Pairs (20). And the log changes too: the two questions to the binding come in another order.
- **There is.** *Toy* (`swapped`), for a language where the binding isn't asked.
- **Not known.** Whether we want it. A binding that sees "a cell for `C`" twice can't tell; one that sees a type or a size can.
  Then it's another claim about logs, and the RFC's claim doesn't cover it.
- **Smallest experiment.** Two `new`s of two types, with a binding that notes the type. Write down the claim that's still true.
- **Depends on.** #4045.

### 28. A cell that becomes plain variables — *to evaluate*

- **Gives.** What a compiler gains most from: a `Ref` that never leaves its function is a local variable.
- **Example.** `r = Ref(0); for i in 1:3; r[] += i; end; r[]`.
- **Relation.** A cell on one side stands beside slots on the other: `r.x` here is slot 3 there. That's more than a dropped
  cell.
- **There is.** Nothing. The dead cell (11) is the case with no slot.
- **Not known.** How to know that the cell never leaves. An address, `===` with itself, a call that gets it as an argument.
- **Smallest experiment.** One cell, one write, one read, no calls: the relation "cell k has in x what slot 3 has", kept by all
  three.
- **Depends on.** 11 for the proof, #4043 for the pass.

### 29. What the rest of the program still needs — *first steps*

- **Gives.** The condition of a pass, computed before the run. Walking backward from the end, each place says what may still be
  asked for: this result, this field, an address, how many more cells.
- **Example.** Before `println(r.x)` the rest needs `r`'s field and no other cell. A loop that makes a cell in each round needs
  room without limit.
- **Relation.** Two states only have to agree on what the rest needs.
- **How needs are joined.** "An address may be asked" holds for a branch if it holds for one side. Cells: add them up in turn,
  take the larger one at a branch, and take a callee's own proved bound. A loop has no bound, unless a number that falls gives
  one: `for i in 1:3` with one cell each time needs three.
- **What the table doesn't say.** An endless loop that asks for nothing passes. It's about what may be asked, and never about
  ending.
- **"Nothing comes after" needs a proof too.** For a file it follows from the text that was read. It mustn't be a switch that a
  caller sets.
- **Not known.** Unknown calls, handlers, and the next command, which isn't there yet when the pass runs. For those the answer
  is "everything". What's left then? First-asked addresses take away the most common reason (17).
- **Smallest experiment.** A body without calls. A proposed table of needs, a checker that looks at each place and its next
  places, and a proof: what the checker accepts is enough for the claim. Then try all small bodies against a direct search.
- **Result for local variables** (*toy*). Going backward, keep every exchange with what it needs, take both arms of a branch,
  and drop a silent assignment that nobody needs. If two starts agree on what's needed at entry, the exchanges are the same, and
  so is all that was asked for at the end. For the two cells above one fact is needed at entry: whether they're one.
- **Where a use hides** (*ran*): `@isdefined x`, a handler that reads the old value, and a conversion in `x::Int = Source()`
  that prints although its result is dropped.
- **Depends on.** #4043 for the checker, #3914 for its forward half, and #3706, a table of what can be true at each place.

### 109. What's known about a body after a pass — *first steps*

- **Gives.** Facts such as "doesn't throw", computed once, that a pass doesn't throw away. #4054's design asks for it by the
  name `Sound-passes`: without it, a rewritten body costs all its callers their facts.
- **On `main`** the manager drops every fact that a transform doesn't declare preserved (`apply`, `apply-drops`). To keep one, the
  transform proves it for that analysis (`t-keeps` in the design). A lemma here would do that once for all transforms.
- **Example.** `f() = (1 + 2; 7)` and `g() = f()`. `g` doesn't throw. A pass rewrites `f`. Is that still known?
- **Three cases.**

| The pass | Which facts stay |
|---|---|
| Its runs are **equal** at each depth and number of steps, up to the bodies | all that speak of runs, by one lemma |
| Its runs are **related** (decision 1) | those that a finite run breaks by its ending or by an exchange: "doesn't throw", "tells nothing". "It ends" by the first part of the claim. Not "keeps the heap" or "same answer again" |
| Any | none that name a place in the code, such as tail calls: these need the map of places, and a proof about the code |

- **Result** (*proved*, on #3963's branch and outside the build). For the pass of entry 22: if no body throws, at any depth and
  number of steps, then no rewritten one does. The lemma holds for each fact that reads only the result, the process and the
  binding's state. The second row is an argument and not yet a proof.
- **Counterexample to keep.** With `Passes` as it is, the second row is false. If Verne refuses the input, any output passes
  (#4053), and a refusal isn't a throw. So the input "doesn't throw", and the output may.
- **Where it can go wrong.** `Passes` speaks of one start, and a fact of every start. A fact about `g` also depends on the
  bodies that it calls, so it can't be stated of `g`'s code alone.
- **Smallest experiment.** #4105.
- **Depends on.** #4054, #4053, #3963.

### 106. A whole call that only the input makes — *to evaluate*

- **Gives.** Dropping `f(x)` for a method `f`, and not only a builtin (22) or a cell (11).
- **Example.** `function total(n); s = 0; for i in 1:n; s += i; end; s; end`, called where nobody reads the answer.
- **What has to be proved about the call.** It ends. It doesn't throw. It tells nothing. What it writes, nobody can find: a cell
  that it leaves in a global is found.
- **Where it can go wrong.** A cut in the middle of the call: the input is still inside, and the output has gone on. The input
  can also reach the depth limit in there, and the output doesn't.
- **There is.** When a body ends (#3942), and that it doesn't throw (#3943), each for one run.
- **Smallest experiment.** `total` in front of `println(1)`, for each limit from 0 to the end of the run.
- **Depends on.** #3942, #3943, #3963.

## D. The machine and other engines

`main` runs calls in two ways: by recursion, and on a **machine** that keeps its waiting callers in a list. RFC 02 has them
compared by whole runs; no run changes its engine on the way (#3768).

### 30. From the recursion to the machine, and back — *exists*

- **Gives.** Prove a pass where induction is easy, and have it on the engine that the binary runs.
- **How.** Input on the machine = input by recursion; the pass; output by recursion = output on the machine.
- **There is.** `eval/lemmas/Agree.antt` proves the two equal with state, binding and exchanges (`s_eval_ir_in_under-agrees`;
  *read*). #3963 uses it already to get from the whole run to the recursion (`run-rooted`; *read*). A comparison of exchanges
  and endings alone would be too weak: a next command needs the state.
- **Not known.** Whether it also carries a claim about the state that a pass leaves behind, for the run that the binary makes.
- **Next to it.** The evaluators for trees, which are to make the same exchanges as the machine (#4001).
- **Also.** Count the lines: a proof carried over from the recursion against one on the machine itself.
- **Result** (*proved*). The theorem of entry 22 speaks of the machine's run, and its proof goes by the recursion: #3963's
  `run-rooted` brings it over in one place, and no statement is looked at twice. The dead cell of #3908's branch comes over in
  two lines.
- **What doesn't come over:** the last frame, the waiting callers, the state at a cut, the backtrace, and whether it was the
  steps or the depth that ran out inside a call.
- **Smallest experiment.** #4036's theorem, moved to the machine, without a second look at any statement.
- **Depends on.** #4036.

### 31. A run cut into turns — *first steps*

- **Gives.** A host may stop a run and go on later, and nobody can tell.
- **Statement.** `a + b` turns are the same as `a` turns and then `b` more: the same state, the same exchanges, and each
  question answered exactly once.
- **Where it can go wrong.** A cut between a question and its answer. A cut after a failed write, before the handler. A cut
  while an exception looks for its handler. Serving an answer costs no statement, so turns and steps count differently.
- **There is.** The listener, and `turn` on `main`. That RFC 02's answers don't depend on where a run pauses is decided.
- **Result** (*proved* for the evaluator's own listener, for all `a` and `b`, outside the build). Go on after `a` only from a
  quiet pause. Going on from an event runs past it, and with `a = 0` the second part has to start as if nothing had been looked
  at. A cut between a question and its answer keeps the question. A caught failure of a write still pauses. An exception finds
  its handler within one turn, so there's no cut in between. For #3024.
- **Not known.** Whether a host may change its own state in the pause. Then it's another claim. What the host may do next in a
  pause is entry 99.
- **Smallest experiment.** The statement for all `a` and `b`, with the four cuts above as programs.
- **Depends on.** #921.

### 32. One large step for k small ones — *first steps*

- **Gives.** The frame of RFC 10: a stretch of a run replaced by its result.
- **Relation.** The same state at both ends of the stretch, with the k steps counted. In between, one run is ahead.
- **There is.** Proved on #2917's branch for the listener and for whole runs, if each jump is right (*read*).
- **Result: checking by running** (*proved*, over #3908's and #2917's branches, outside the build). A table of stretches is
  right exactly if, for each entry of length k, the listener with it and the one without agree after k and after k + 1 turns,
  under a binding that refuses everything and marks that it was asked. That includes a call inside a `try`, and an entry that no
  longer fits into the limit. → #4108.
- **An entry depends on the room for callers.** The same call returns 7 with one place left and overflows with none.
- **Counterexample to keep.** A stretch in which a write fails and the failure is caught. The end state looks as if nothing had
  happened, and the binding saw a write. So "silent" is said of the exchanges and not of the end state.
- **Not known.** A stretch that makes a type, or a cell. A large step inside another. A loop as one large step, with k known
  only at the end. A throw that is caught inside the stretch, with nothing asked or told. It may count as silent if place,
  handlers and state agree at the end.
- **Smallest experiment.** One row at limits k − 1, k and k + 1, inside a caller that catches.
- **Depends on.** #2917, #2922.

### 33. Fast code that has to ask something in the middle — *first steps*

- **Gives.** Fast code for functions that print, make cells or call C.
- **Relation.** Not one stretch but a chain: silent up to the question, *the same question*, the real answer, silent again.
- **The first half is there** (*proved*, outside the build): a stretch may end with the question put and not yet answered. The
  listeners needn't change. → #4108.
- **Not known.** What the fast code holds while it waits. If the answer is a refusal, the slow run throws from a certain place,
  and the fast one has to throw from the same.
- **Smallest experiment.** A stretch with one `println` in it, answered once with yes and once with no.
- **Depends on.** 32.

### 34. A caller that disappears — *first steps*

- **Gives.** Tail calls (#1690): `f(10^6)` runs without a million waiting callers.
- **Example.** `down(n) = n == 0 ? error("end") : down(n - 1)`. Both runs throw, and one has a long list of callers.
- **Relation.** The output's list of callers is the input's without those that only wait to pass a value on. For the dropped
  ones a record of the last few is kept, for the backtrace. The input may take several returns where the output takes one.
- **Where it can go wrong.** A handler that waits in the caller. Work after the call. An exception that's being handled. A type
  parameter that's still needed. One run reaches the depth limit and the other doesn't.
- **A value handed over in a local variable** isn't safe yet: if the frame has fewer places than the body says, the write is
  lost and the read throws, where a tail call would have given the value (#1695; *read*). What helps: the code is well formed,
  and the frame has at least as many places as it says. Then every marked end hands the value on (*toy*, over the walk's own
  definition). #4004 leaves local variables out until that's proved.
- **Result for runs that are cut** (*toy*, 318 declarations). No pair of limits need give the same record: with a budget of four
  steps for each call, the short stack writes three times, and the long one writes no times or four, whatever its budget. So the
  records are covered and not equal. What does hold: the long one at depth d + t and t + C steps covers the short one at depth d
  and t steps, with one C for all silent ends of bodies. For runs that end, value or throw, exchanges and the binding's state
  are equal.
- **There is.** RFC 13, decided, and the plan of #1697, with a simulation and a claim about the printed trace. `tail_at` decides
  which calls qualify (#1695), and that nothing but the value is left to do after such a call is in work (#4005).
- **Smallest experiment.** #4041: the same relation of callers for a tail call and for an inlined body.
- **Depends on.** #1697.

### 35. One frame for engines, tail calls and passes — *to evaluate*

- **Gives.** Each of them states the same three-part claim (decision 3) and answers the same table (decision 4). Only the
  relation of states differs.

| Part of the state | Engine | Tail call | Inlining | A dropped cell |
|---|---|---|---|---|
| cells, types | equal | equal | equal | up to a map |
| exchanges | equal | equal | equal | fewer questions for cells |
| waiting callers | nested calls against a list | without some | one more or less | one by one |
| steps, depth | equal | fewer callers | fewer | fewer steps |
| what may happen next | the same question or none (99) | the same | the same | the same |

- **Not known.** Whether one definition with these four as parameters stays readable, or whether four definitions with one
  README do as well.
- **Smallest experiment.** #4041 writes the row "waiting callers" as a parameter of #3963's lift. If two of the four can use it,
  go on to the next row.
- **Depends on.** #3963, #4041.

### 36. A native frame that can become an evaluator's frame again — *to evaluate, far*

- **Gives.** A JIT or transpiler that may give up in the middle of a function and go on in the evaluator.
- **Relation.** At some places, a map from registers and native slots back to the evaluator's frame: place, slots, handlers,
  version, and what has been asked.
- **There is.** RFC 02's rule that a run stays on its engine. As long as that holds, whole runs are compared and no such map is
  needed (#3768).
- **Not known.** Whether we ever want to change engines inside a run.
- **Smallest experiment.** On paper: the map for one function with one safe place, and the list of what a debugger or a
  collector would read there.
- **Depends on.** 21, 32, #3768.

### 37. From one command to a whole session — *first steps*

- **Gives.** A theorem about what a user sees when a file runs, and not about one body.
- **What's between.** Reading the text, lowering, installing methods, one command after another, a host that is made anew for
  each step (`cli/verne/src/main.rt:192`), printing the answer.
- **There is.** Two commands in a small form (#4040). The session proved for told hosts (#3686), and the binary's own step, given
  that the told binding keeps its file (#3946).
- **Not known.** What a pass has to claim about a session that is open, where the next command isn't written yet. The part's
  claim "from any two related states" is meant for exactly that. The cheaper way: such a pass runs only on whole files, where
  nothing comes after.
- **The price of the cheap way.** In an open session every cell stays. Count, over real sessions and files, how many cells could
  go only because the file is known to its end.
- **At the prompt more is seen.** Each command's answer is shown there, and a file shows only what it prints. `C(1)` alone on a
  line is dead in a file and visible at the prompt. So #4037's table needs both.
- **Lowering reads the state, too:** which names are defined, and as what. So the next statement, lowered from two related
  states, has to give related code. #3908 leaves that out (*read*).
- **Bodies belong to the state.** A later command may call any method, and some of them were rewritten. So two related states
  also have tables of methods in which each rewritten body belongs to its old one.
- **Smallest experiment.** #4040. Then a file with three commands, where the second one defines a method.
- **Depends on.** #4040, #3686.

### 99. What may happen next — *first steps*

- **Gives.** An engine that needs several turns where another needs one can still take its place, also for a host that answers
  step by step.
- **Example.** `println(7)`. One engine asks at once. The other first gets the text ready, for one turn, and then asks. After
  one turn the first waits for an answer and the second doesn't. Neither has told anything yet, so the two lists of exchanges
  are equal. An answer given now is right for the first, and the second has no place for it.
- **Relation.** Two states belong together only if the same is allowed next: go on, or an answer to the same question. That
  isn't in the map of cells and not in the exchanges. It's a condition of its own.
- **Who needs it.** Whoever pauses a run and shows what it waits for: the listener, another engine, two tasks. A binding that
  answers at once can't see it, so the claim for passes stands without it.
- **There is.** A proof, in a small machine and for RFC 02's own contract for engines: no relation that meets the contract pairs
  those two states, and the engine meets the contract if its extra turn is paired one step earlier (*toy*). So the difference is
  in the proof and not in the engine.
- **Not known.** The same with several such turns in a row, with a fault while getting ready, and with a limit of turns that
  ends in between.
- **Smallest experiment.** The first real engine that gets a write ready in a turn of its own: stop just before the answer,
  compare what's allowed, and go on once with yes and once with no. The box is in #4041.
- **Depends on.** 31, 35, #3768.

## E. Fast code, known inputs, and proposals that nobody has to trust

### 38. A program with some of its inputs known — *to evaluate*

- **Gives.** `pow(x, n) = n == 0 ? 1 : x * pow(x, n - 1)` with `n = 3` becomes `x * (x * (x * 1))`.
- **Statement.** For every `x`, if the check at the front says yes, the special program gives what the general one gives. If it
  says no, the general one runs, from an untouched state.
- **Relation.** The general run takes many steps where the special one takes few. The answers of the known part are carried in
  (24).
- **Where it can go wrong.** What is computed beforehand would have thrown, or printed, at another time. A method that was found
  beforehand isn't the one that's found now. The check itself changes the state (it finds methods, and that can make types). The
  check comes too late. Once something was told, there's no way back to the general program.
- **When the check runs.** Once, after the arguments are evaluated. In `f(r[], advance(r))` a miss keeps what `advance` did, and
  the ordinary call gets the first value as it was then (*toy*; *ran*).
- **The same method isn't the same call.** While an argument is evaluated, a new method for something inside `f` can appear.
  `invokelatest(f, …)` sees it, the ordinary `f(1)` after it doesn't, and `f`'s own method is the same each time (*ran*). So the
  special code belongs to a method *in a version*.
- **Not known.** How much is left after #3919 and RFC 10. Perhaps this is only both of them in turn.
- **Far.** The same statement about `eval` itself: its first input is the program. `eval` made special for one program is that
  program, compiled.
- **Smallest experiment.** #4050: one function with one known argument, by hand, and three changes that the check has to notice.
- **Depends on.** 24, 32.

### 39. Check the one result, or prove the program that makes it — *to evaluate*

- **Gives.** A choice for each pass. A proved specializer is right for every program, and hard to change. A checked result costs
  a check each time, and what made it may be anything.
- **Example.** The residual program of 38: check it beside the general one, or prove the function that produced it.
- **There is.** Both, each for one small kind of rewrite, proved over the evaluator outside the build. #4036's pass takes 209
  lines of its own and 363 that a next one can use. #4043's checker takes 188 and its proof 384. The checker covers branches,
  handlers and loops, the pass covers calls and method bodies. So for one pass a checker isn't the smaller way.
- **Also.** A check of one finished run says something about this run. A compiler needs the answer before the program runs.
- **Smallest experiment.** The same rewrite in both ways: a branch on a known `Bool` becomes a jump. Count proof lines, and the
  time of a check.
- **Depends on.** #4036, #4043.

### 40. A small checker with a proof, for rewrites that anybody proposes — *first steps*

- **Gives.** An optimizer may have mistakes. Nothing wrong gets through.
- **Statement.** If `accept(input, output, reasons)` says yes, then `Passes` holds for the two.
- **What the reasons are.** Which places belong together; what holds at each pair of places; for each step, which rule covers
  it; for a stretch where only one side moves, a number that falls.
- **It has to refuse.** A step to a handler that was left out. A fact about a method that has changed since. Two reasons that
  rest on each other. A stretch where one side waits for ever. Code that isn't the code that runs.
- **What a row owes.** The checker looks at the two instructions itself. Every answer that they can get has to lead to a checked
  row, or both runs end alike. And between two uses of a row *both* sides must have moved; else a silent loop would explain a
  `return` (*toy*).
- **Two tables in turn.** Their rows can be joined over the middle program: 9 and 7 rows became 7. On a loop that prints, the
  join lost two steps that were needed, though the second table changed nothing. So a join is checked again, and if it fails,
  both tables stay (*toy*).
- **What it relies on, the checker can list itself,** also a call behind a step that was skipped, and one that has *no* method
  yet (*toy*).
- **Result: a first one is proved over the evaluator** (#4043, outside the build), for bodies without calls. A deleted statement
  becomes a jump to the next. The reasons say for each place up to which result the two runs may differ. Of all 111,151
  proposals for bodies of up to four statements it accepts none that changes the run (*ran*).
- **Equal runs are enough for such rewrites.** Two bodies that do the same at every limit are a pass, whatever `Passes` asks:
  one lemma of 36 lines, for this checker and for #4036's pass (*proved*, outside the build).
- **Later uses of the same form.** "The rest never asks for an address", "at most k cells more": tables that a search finds and
  a checker reads (29).
- **Not known.** From how many passes on a checker is the smaller way. The first one isn't (39).
- **Also.** The pair of runs and the reasons exist in the proof only. The program that runs carries neither. Not all pairs of
  places: the equal ones first, then a map between places, then a few chosen pairs.
- **Smallest experiment.** It's done (#4043). Next: a branch on a known `Bool`, and then calls, with #4036's part for unchanged
  code.
- **Depends on.** #4036, #3914, #3952.

### 41. Proposals from a search or from a model — *to evaluate*

- **Gives.** Rewrites that nobody thought of. The search may be slow and may guess; only the checker (40) counts.
- **Example.** All bodies of three statements that give the same as a body of five on a thousand inputs. Then the checker.
- **Not known.** Whether a model's *reasons* are any use, or only its program. And how many proposals fail for want of a rule
  rather than because they're wrong. That's the list of rules to add next.
- **For deletions we know it** (*ran*, #4043): 14,317 proposals accepted (4,681 with nothing deleted), 44,045 wrong ones refused,
  and 52,789 right ones refused. The rules that are missing most: a jump or branch that goes (23,515), a call that stays
  (9,833), a `try` that goes (9,399).
- **Smallest experiment.** Twenty proposals for ten small bodies from `Base`. Sort the refusals: wrong, or no rule for it.
- **Depends on.** #4043.

### 42. Small rules instead of whole passes — *to evaluate*

- **Gives.** A list of rewrites such as `x + 0 → x` on `Int64`, each with one lemma, used by one proved engine.
- **Where it can go wrong.** `x + 0.0` isn't `x` for `-0.0`. `x * 0` isn't 0 if evaluating `x` throws. And `+` has to be the `+`
  that's meant (47).
- **Is "one statement changed, all else unchanged" (#3915) already that engine?** For statements of the program it is; within a
  body it says nothing. It wants the proof from any two related starts. Where the old and the new code run alike from *every*
  start, that follows if the old code is related to itself (*proved*, outside the build).
- **Smallest experiment.** Two rules through #3915's theorem, the second one without a new lemma about programs.
- **Depends on.** #4036, #3915.

### 43. Many equal programs held at once — *to evaluate*

- **Gives.** All rewrites applied and none chosen until the end, as equality graphs do. Each choice comes with a chain of rules,
  and that chain is just what a checker (40) wants.
- **Not known.** Order and throwing. Such graphs like expressions without effects.
- **Smallest experiment.** Integer expressions from one body, five rules, the chain given to the checker.
- **Depends on.** 40, 42.

### 44. Which steps belong together — *first steps*

- **Gives.** Loops with another number of rounds, a loop that's unrolled, two loops made one.
- **Example.** `for i in 1:4; s += i; end` against two rounds that add two numbers each.
- **Three plans.** Step by step on both sides. One side moves alone for a while. One whole run and then the other. The last
  always works and needs the most knowledge about each run.
- **There is.** One body against one body, with statements dropped (#3963). In a small machine: both move together, or either
  one alone and silently, as long as a number of its own falls; then every cut of one run has a partner in the other (*toy*). A
  bound on how many steps the partner needs isn't part of it, and #3908 wants one.
- **An output that needs more steps in each round** falls out of #3963's rule, which asks for a step of the input's for each of
  the output's. It doesn't have to (*toy*): compare the two only at chosen numbers of steps, as long as there's always a later
  one. The rest follows if records only grow and an ending stays. → #4106.
- **Not known.** Who chooses the pairing. A person at first, then the reasons in 40.
- **Smallest experiment.** The unrolled loop, with a claim at the start of each second round.
- **Depends on.** #3963.

### 45. A checker that says what it couldn't show — *first steps*

- **Gives.** Instead of "no": the first place where the two part, what would be needed there, and a small program that may show
  the difference. It's an error message for whoever wrote the pass, and a test case.
- **For a kept statement** the reason is a path: from the value that's written to the first use that counts (*ran*, in a small
  checker). Dropping the statement needs that no such path exists.
- **There is.** #4043's checker names the place and the missing fact at each refusal (*proved* for twelve examples, one for each
  case).
- **Not known.** Whether the first gap is the useful one.
- **Smallest experiment.** Write down why each of the 1,351 refusals "a result that may differ is read" (41) happens, and
  whether the named place helps to change the proposal.
- **Depends on.** #4043.

### 104. One rewrite that makes room for the next — *to evaluate*

- **Gives.** What makes folding worth it: once an answer is known, a branch goes, and what stood in the branch goes too.
- **Example.** `debug() = false; g(x) = debug() ? println(x) : x + 1`. First `debug()` becomes `false`, behind a check that the
  same method is still found. Then the `if` goes.
- **Statement.** The last program is right for the *first* one, under the first check.
- **Where it can go wrong.** After the second step nothing in the code shows that it relied on `debug`. If the reason goes with
  the branch, a new `debug() = true` isn't noticed.
- **Not known.** Whether two results, each checked alone, chain by entry 5, or whether the whole has to be checked once more.
  The condition of the second step holds only behind the check of the first.
- **Smallest experiment.** The example both ways, and then with `debug` defined anew.
- **Depends on.** 5, 38, 40. It's a second part for #4050.

## F. Methods, `Base`, and functions we don't know

### 46. One contract that several methods meet — *first steps*

- **Gives.** A caller's proof that stays when another method answers.
- **Example.** `findfirst(p, (false, 1))` gives 1; after `p(::Bool) = false` it gives 2. A caller that needs only "something was
  found" stays right.
- **There is.** #3704, for one run. #3782 for methods with `where`.
- **What two runs add.** Two methods that meet one contract, side by side: which callers can't tell them apart? If the contract
  fixes the result, all. If not, those that use only the contract.
- **Not known.** Whether a family of methods, open for new ones, can share one proof with the type as a parameter.
- **Smallest experiment.** Two methods with one contract that leaves something open, one caller that keeps to it and one that
  doesn't.
- **Depends on.** #3704.

### 47. A fast method behind the real dispatch — *first steps*

- **Gives.** Verne's own fast code for `x != y` on two `Int64`, without changing what a program may define.
- **Example.** `Base` has `!=(x, y) = !(x == y)`. A program that defines `Base.:(==)(a::Signal, b::Signal)` changes what `!=`
  does for `Signal`, though nobody touched `!=`.
- **Statement.** After dispatch chose this method, and if `==` and `!` are found where they were when the proof was made, the
  fast code gives the same.
- **Three results, each with its own number.** The source gives this answer. The fast code gives the same, errors included. A
  real program gets there, and it's faster. How many steps are saved is measured again for each version, and isn't part of the
  claim.
- **When the fast code steps aside.** The result goes to a place that it doesn't know. A question is still open. A handler is
  active that it can't treat. A body is missing. Each time the state is as it was before.
- **Where it can go wrong.** A `using` that changes what a name means. An old frame that sees older methods. A method that's
  there without a body.
- **There is.** #2703 has one such method proved, #2922 the rules, #3906 the same for `hash`.
- **Also.** How the table of methods is stored doesn't matter for the claim. Which method was chosen does.
- **Smallest experiment.** #4039's use for #2703's method.
- **Depends on.** #4039, #2922.

### 48. "The same as the source" and "right" are two claims — *first steps*

- **Gives.** Both can be proved, and neither gives the other.

| | the same as `Base`'s source | right by its mathematics |
|---|---|---|
| a fast copy of a wrong method | yes | no |
| a corrected method | no, at the places that were wrong | yes |

- **An example where the two part each time.** Search for `"a\xce"`, a broken string, in `"aα"`. rc2 finds it, in the middle of
  the `α`. Our repaired build doesn't (case 0013). A search byte by byte agrees with rc2 on all 32 texts tried, and one by whole
  characters on two (*ran*).
- **There is.** #3905 has the stages for proofs about `Base`'s source. ADR 1: a proved Julia bug is corrected in Verne.
- **Not known.** How to write down what a correction changes, so that the third claim, "nothing else", can be proved.
- **Smallest experiment.** One corrected method with three theorems: right everywhere; the same outside a named set; different
  on each member of it. Count, too, how many calls were right before and still are. Without this number, "the same outside the
  set" may speak of nothing.
- **Depends on.** #3905, #4039.

### 49. The same answers at the calls that are made — *first steps*

- **Gives.** Decision 8, as a theorem over `eval`.
- **There is.** *Toy* (`same-run`). It fails where a caller relied on the mistake: `tryparse(BigInt, "1 2")` gives 12 in rc2 and
  `nothing` in our repaired build. A caller that tested for 12 changes too (*ran*).
- **Smallest experiment.** #4039.

### 50. A function we don't know, which keeps state — *to evaluate*

- **Gives.** Two versions of `findfirst`, or of `sort`, are the same *for every* function that they are given.
- **Example.** `p` counts its calls and sometimes throws. A search that asks `p` for all elements first finds the same place,
  and yet it's another function.
- **Relation.** Both call `p` with related arguments, in the same order, from related states. Then, and only then, `p` gives
  related answers and leaves related states. `p` itself is unchanged code, so this is the walk (79).
- **When the eager search is the same after all:** exactly if no element gets a yes before another one is asked (*toy*). And an
  equal end isn't enough: what differed on the way may have been overwritten. So the two are compared after each element.
- **Three claims that differ.** Some match is found. The same search is done. A repeated question may be left out.
- **Not known.** A `p` that is itself changed by a pass, or that comes from the outside. One whose answer isn't a `Bool`, or
  that has no method for the second element: then both searches have to fail in the same place. A `p` whose answer depends on
  its type parameter, `p(x::T) where {T} = T === Int`: both searches have to find the same `T`, too.
- **Smallest experiment.** #4047: a search over two elements, two ways of writing it, and the eager one refused.
- **Depends on.** #3963, #3704.

### 51. The answer together with the state it was found in — *first steps*

- **Gives.** Proofs about a chain of calls that don't fall apart into cases that can't happen.
- **Example.** A search stops at 1 or at 2, and each time leaves other types behind. Two separate facts, "1 or 2" and "one of
  these two states", allow four combinations. Two of them never happen.
- **Another.** `p` holds a ticket. It may answer yes and spend it, or answer no and keep it; asked without a ticket, it throws.
  From "yes or no" and "spent or kept" by themselves, "no, and spent" can't be ruled out, and then the next question would
  throw.
- **How to say it.** One promise about four things: the element, the state before, the answer, the state after. After a yes the
  caller gets the place and that state. After a no the search goes on from that state. After a throw the handler gets it.
  Nothing is lost that way, if `p` may count its calls, and nothing has to be known about elements after a sure yes (*toy*).
- **The same promise isn't the same search.** Three methods for `p` keep it and stop at 1, 2 and 2 (*ran*). To replace one by
  another, more has to be equal: here, the answer to the first question.
- **There is.** #3704 met this with real methods of `Base`. In #3963's rule for a call the caller has to go on from *any* two
  results that fit together, and isn't told which runs they came from (`calls-follow`; *read*). #4100 hands it those runs.
- **Not known.** How many states two searches in turn have. Combining alone doesn't keep the number small.
- **Smallest experiment.** Two searches in turn: "it stopped at i, and then this state". Count the cases with and without.
- **Depends on.** #3704.

### 52. Another version of a library, or of a module that's compiled alone — *to evaluate*

- **Gives.** Exchange one module and know which programs don't notice.
- **Example.** `Base`'s `Dict` against another one, with the same functions around it and other fields inside.
- **Relation.** The two hold different cells for the same contents. Outside code may touch them only through the module's
  functions. Julia doesn't forbid the rest: `d.slots` works.
- **Not known.** How to say "only through its functions" in a language where fields are open. And the other direction: functions
  of the module call back into the program (`hash`, `==`).
- **Smallest experiment.** A counter with one field against one with two, three functions, and a proof for all programs that use
  only those. Then the program that reads the field.
- **Depends on.** 50, 86.

## G. Reuse after a change

### 53. A graph of facts, and what each one relies on — *first steps*

- **Gives.** After a change, only what relied on it is proved or computed again.
- **What an edge says.** Not "depends on `g`" but *which promise of `g`* was used. If `g` promised "1" and now only promises "an
  integer", a caller that needed an integer can stay.
- **Who may say what.** A tool without a proof may write a report, or guess what is worth proving. Only a proved fact may take a
  check away. And a stored answer is data that the program uses, while a fact is gone when it runs. So the two are kept apart.
- **There is.** On `main`: one table of facts for each code (`XCode.facts`, #4274), filled by the analyses that the `passes`
  crate runs on demand. Among them are the effect marks (#3929), which hold in a version if every reading of the proof finds
  there what it found (#3938); the first kind is inferred and proved (#4339). Planned: facts for given argument types, and
  readings that notice *every* change (#3952).
- **Where it can go wrong.** A change two calls away. A new `using` that makes a name mean two things. A global that had no
  value and now has one. A field that changed in place, with no new version. Facts that rely on each other in a circle: each
  looks fine, and none is proved.
- **A constant that names a cell** never gets a new value, and what's in the cell changes all the same, also through another
  name (*ran*). So a proof may use *which* cell it is. What's in it needs evidence of its own.
- **Not known.** What looking costs against computing again.
- **Smallest experiment.** Three functions in a chain, one promise on each edge, the five changes above.
- **Depends on.** #3952, #3914.

### 54. Proving that a change can't matter — *to evaluate*

- **Gives.** Keeping a fact isn't only allowed by a list of readings; it's a theorem about two runs, before and after the
  change.
- **Statement.** If a run finds none of its methods through the new entry, it's the same run with and without the entry.
- **Example.** Add `g(::String) = 1` to a program that calls `g(1)`. Then add `g(::Int) = 2`.
- **There is.** #3782 for one case: a method with `where` that can't take a call still can't. #1553 wants the same for the cache
  of dispatch: an answer stays when the table of types grew.
- **In Verne it isn't true today** (*ran*). `f(x::Int64) = 1` answers `f(1)`. Then `k(x::T) where {T<:Vector} = 2` comes in, a
  method of *another* function, and the next `f(1)` is refused (R1580; #2462). The search can't decide that the new entry
  doesn't fit. So the statement has to ask that the search says no, not only that nothing is found.
- **Not known.** A method that fits and loses, and one that makes a call ambiguous. Types that the new method's signature
  brings.
- **Smallest experiment.** #4048.
- **Depends on.** #3963, #3782.

### 55. From nothing against reused, as a test — *to evaluate*

- **Gives.** A test for every cache we have, with no proof.
- **How.** The same session twice: once with all caches, once with none. Results, output, and the facts that were used have to
  agree. A cache may miss too often; it may never answer wrongly.
- **There is.** The dispatch cache, and both evaluators to compare.
- **Smallest experiment.** The conformance programs with the dispatch cache switched off. Then random sessions that define
  methods between calls.
- **Depends on.** Nothing.

### 56. Rough steps kept as rough steps — *to evaluate*

- **Gives.** A cheap answer now, and a better one later, for whole packages: first "anything changed: forget all", then "a
  method of `g` changed: forget what called `g`", then 53.
- **Not known.** Where the time goes. Without numbers the first may do.
- **Smallest experiment.** For a session with a hundred definitions: how many facts each of the three forgets.
- **Depends on.** 53.

### 107. Another method wins, and the caller's proof stays — *first steps*

- **Gives.** After `k` got a new body, `g` isn't proved again. Only what `g`'s proof needs from `k` is.
- **Example.**

  ```julia
  k(x::Int) = 1
  f(x::Int) = k(x)
  g(x::Int) = f(x)
  gate(x::Int) = g(x) == 1 ? 1 : error("gate")
  k(x::Int) = x
  gate(0)               # was 1, and now it throws
  ```

  With the new `k`, `g` still gives an `Int` and still doesn't throw, in rc2's own inference too (*ran*). `gate`'s proof had
  used that the answer is 1.
- **The rule.** The caller's proof is made once, for *every* callee that keeps a list of promises. If it goes through, the list
  is complete. After a change, two things are looked at: the same body of the caller is found, and the new callee keeps the
  promises (*toy*).
- **What inference forgets today.** Its stored answers for `f` and `g`, in rc2 (*ran*):

  | A new method `k` | an `Int`? | 1? | doesn't throw? | forgotten |
  |---|---|---|---|---|
  | for `String`, or for `Any` | yes | yes | yes | none |
  | gives back `x` | yes | no | yes | both |
  | throws at 0, else 1 | yes | yes | no | both |

- **In a circle.** `a(x) = b(x)`, and `b(x) = iszero(x) ? 1 : a(0)`. Put a throw in place of the 1. "`a` is safe if `b` is" and
  "`b` is safe if `a` is" both hold, and both functions throw (*ran*). So a group is proved together, step by step: a call may
  use the claim only for fewer steps (*toy*).
- **How to test it.** Ask for each stored fact itself, at every depth. A test of what `gate` gives never asks for the fact about
  `g`; one with three nested calls misses a throw in the fourth (*toy*).
- **Not known.** Whether the promises are cheaper to prove than the caller. Methods that are ambiguous, cells that are read,
  answers of a binding.
- **Smallest experiment.** #4101.
- **Depends on.** 53, #3952, #3914.

## H. A laboratory for differences

### 57. Two Julias, with a record of the places that were reached — *first steps*

- **Gives.** For each program: can our repaired Julia change it at all? If the old build reaches no repaired place that answers
  differently, no.
- **Relation.** None is needed up to the first such place. The runs are one run.
- **There is.** A direct comparison of the two builds, which found eight lost answers that no test had seen (#3969). The lemma
  (*toy*), and the programs of decision 8 and entry 49 as examples that do change (*ran*).
- **Result** (*ran*). 25 changed methods from our repaired build, loaded into plain rc2 beside the old ones, and 184 small
  programs. 46 got a note. The output of 40 changed, and all 40 were among the 46. For that the record had to look through
  functions that only hand a call on: `mod2pi(-1f-10)` changes one step further down, and without that step it was missed.
- **When a clean record lies.** `nextpow(1.1, 17.449402268886452)`: the copy of the new `nextpow` still called the old `^`, and
  nothing differed. The repaired build gives 19.194342495775096 (*ran*). So what a copy calls has to be the new one, too, or the
  place counts as *not covered*.
- **It finds the first difference and no later one.** In

  ```julia
  r = rem(UInt8(nextpow(2, 3)), 0x03, RoundUp)
  r < 0 ? nextpow(2, Int8(65)) : 0
  ```

  only the repaired build makes the last call, and that one throws (*ran*).
- **A second condition, on the old run alone.** If every repaired method that the old run calls was right there, the caller
  keeps its state and all it told (*toy*, for methods without effects of their own). It says which calls to look at, and a
  caller that hides the difference can't hide it from a comparison of calls.
- **Not known.** What a "place" is when the repair is in lowering or in C and not in a method. For methods with effects: the
  record of a call has to hold the version, the body, the arguments and who else holds them, what it changed, what it asked, and
  whether it returned or threw.
- **Each repair alone, too.** With only the `^` inside `round` repaired, 1,104 right answers were lost and 1,715 won. With both
  repaired none was lost (*ran* by the reading; #3956).
- **Also.** With several repairs, every combination is compared with the original.
- **Smallest experiment.** #4042: one repaired method, and a build that notes when its answer differs.
- **Depends on.** Nothing in `eval`.

### 58. The first place where two runs part — *first steps*

- **Gives.** Not "these two outputs differ" but "here, in this call, the first exchange differed, and these two states led to
  it".
- **How.** Both runs record what they ask and are told. Walk along both until they part; then make the program smaller while
  they still part in the same place.
- **There is.** Runs as plain data: a failure opened elsewhere and walked backward (#2705). Verne records its exchanges.
- **Also for a right pass:** the smallest budget at which the two records differ. For a dead cell that's 3 turns: the input has
  asked for its cell and is cut, the output has returned 7 (*proved*). A good first case for a test that names the clause of
  `Passes` it's about.
- **Not known.** Whether the first difference is the cause. After a dropped cell all numbers differ, so the record is read
  through the map.
- **Also.** For a proof that got stuck, a table of both runs: place, limits, depth, record, handlers, map, and why this step was
  taken.
- **Smallest experiment.** A run of the recursion with a planted mistake against the machine. How far from the mistake is the
  first difference?
- **Depends on.** #2705.

### 59. Five pairs, one harness — *to evaluate*

- **Gives.** One tool for: recursion and machine; with a pass and without; Julia and Verne; old Julia and repaired Julia; two
  methods with one contract.
- **What differs.** Only what counts as the same (2). That's a parameter and is printed with each result.
- **There is.** `difftest` for the third pair, tests for the first.
- **How a test finds the map.** It walks both states from their roots in the same order and numbers cells and types as it meets
  them. If the two numbered copies are equal, the states are the same up to a map.
- **Smallest experiment.** The third pair's programs through the first pair's comparison, with exchanges and state and not only
  with output.
- **Depends on.** 2, 58.

### 60. Sibling cases — *to evaluate*

- **Gives.** From one program that shows a difference, its neighbours: another type, a handler around it, one cell more in
  front, the same in a second command, one step less before the cut. Together they are one table: the program, what the pass
  should say to it, and what tells the two runs apart first. Whoever writes a new pass goes down the table.
- **Why.** One change at a time says what the difference hangs on. Two changes don't.
- **Not known.** Which axes find the most. The rows of the table of who can tell (#4037) are the first list.
- **Smallest experiment.** Ten known differences, five axes each. Count which axis makes the difference go away.
- **Depends on.** #4037.

### 61. What a normalized comparison hides — *to evaluate*

- **Gives.** Before two outputs are compared, something is always taken out: addresses, world numbers, the path of a file, the
  order of a `Dict`. A real mistake may hide in there. Two programs that are both wrong agree, too.
- **How.** Each rule that takes something out has a planted mistake that it must *not* swallow.
- **There is.** #773 on world numbers in an error message.
- **Smallest experiment.** List what `difftest` takes out. For each: a change in Verne that only shows there.
- **Depends on.** Nothing.

### 101. The inputs that a comparison never tries — *first steps*

- **Gives.** Two builds, or two methods, that agree on all inputs tried may never have met the one where they differ.
- **Example.** `tryparse(BigInt, "--5")`: plain Julia gives 5 (#189), our repaired Julia `nothing`, and Verne means to give
  `nothing` (case 0008 in `variants/`) and gives 5 (#3667; *ran*). The generator that makes such texts for `difftest` never puts
  two signs in front. It avoids the difference on purpose, and nobody counts what it avoids (*read*).
- **A caller can hide it too.** On all 70 texts of up to two signs and one digit, plain rc2 is wrong on 20 (*ran*). A caller
  that only asks "is it a number, and not zero?" sees 18 of these.
- **How.** For each place where two builds are known to differ, the generator has to reach it, and the answer is compared before
  a caller sees it. As a check from outside: a right answer by a third way, such as the grammar.
- **One part of an answer.** For `cis(complex(Int16(0), typemin(Int16)))` plain rc2 has 0 in the real part and infinity is
  right. A test that looks only at the imaginary part passes on both (*ran*).
- **A test can hide it as well,** if it expects our own answer where plain Julia is right (#3955).
- **Smallest experiment.** #4052: the 70 texts, both builds and Verne.
- **Depends on.** Nothing. Verne's own answer waits for #3667.

## I. Bindings

### 62. The same for every binding that a run can't tell apart — *first steps*

- **Gives.** One proof for all hosts that give the same answers to the questions that are *really asked*.
- **Statement.** If two bindings agree on each question that the first run asks, the runs are the same.
- **There is.** A run that asks nothing is the same under every binding (#3942). A program that asks for no pointer's number is
  the same under both ways of numbering addresses (`same-run`, #3963; both *read*).
- **Result** (*proved*, 250 declarations, on the evaluator's equations for control as #3942's branch has them, with the
  machine's operations as parameters; not yet over the crate's own files). Go through the first run's record, starting from the
  other binding's *own* state. If it gives the recorded reply to each question in turn, its run has the same record, ending and
  machine, and it's left where those replies lead it. The other way round as well: runs with the same record had the same
  replies. Limits and failed writes are in. What the two would say to questions that nobody asks doesn't matter. → #4103.
- **A relation between two bindings' states needs a first pair.** "Each question keeps it" is also true of a relation that holds
  for no two states. So a theorem that rests on one names two states that are related (*read*, for `same-run`).
- **Not known.** The same for two runs whose cells have different numbers: then the questions match only up to a map.
- **Smallest experiment.** A program that prints only in one branch, under a binding that prints and under one that refuses.
- **Depends on.** #3963.

### 63. What a run reads, and what it changes — *first steps*

- **Gives.** A **footprint**: the part of the state that a run touches. Two runs that differ elsewhere are the same.
- **Two directions.** What fixes the answer. And what may be changed without anybody noticing. The first is for reuse (24), the
  second for tasks (74) and for dropping writes.
- **Four facts, four names.** At the end it's as it was at the start. This cell is new. Only these cells were touched. Nothing
  was written on the way. The first doesn't give the last.
- **What the short words don't exclude.** A run that doesn't throw and isn't cut may still be refused. One that tells nothing
  may still ask.
- **Where it can go wrong.** Two names for one cell. A write that is put back before the end: at the end nothing changed, and
  yet another task could see it. And "no exchange" says nothing about writes to cells, nor does "as many cells as before".
- **There is.** #3911 plans footprints for one run. Its first layer is on `main` (#3943): doesn't throw, and keeps a measure.
- **Smallest experiment.** `g(a, b) = (a.x = 1; b.x)` with `a === b` and without.
- **Depends on.** #3911.

### 64. A computed answer carried to another binding — *first steps*

- **Gives.** What was computed while compiling, with a host that only listens, holds in the real run.
- **Relation.** 62 and 24 together: another binding *and* another start.
- **There is.** `folded-anywhere` for runs that asked nothing, from the same start (#3942; *read*).
- **For a run that asked** the rule in 62 says it. But a reply that matches lets one *play back* an exchange and never leave it
  out. Two reads from a stream give 7 and 8. With 7 written in place of the first, the second gives 7 (*ran*).
- **Not known.** A run that made cells: the real binding has to grant them, and in the same order.
- **Smallest experiment.** `folded-anywhere` with one cell made and read.
- **Depends on.** 24, 62.

### 65. A record played back — *to evaluate*

- **Gives.** A failure on one machine runs again on another, from the list of answers.
- **Statement.** A run under a binding, and the same program under one that reads the answers from the first run's record, are
  the same, step by step, and use up the record.
- **Example.** The first print fails and the program catches it, the second one works. A replay that only knows the text printed
  gets this wrong.
- **Result** (*proved*, as in 62). A tape is a binding like any other. And if a reply differs, no stored place to go on from is
  needed: start the call again, read back the replies that came so far, and then ask the live binding. That's the same as
  running directly, also with the caller around it. Nothing is written twice, if every effect goes through the binding.
- **There is.** #2705.
- **Not known.** A record can also say *when* something came in from outside. Then it needs a clock: entry 100.
- **Smallest experiment.** The statement for the example, then for all runs by the lift.
- **Depends on.** 62.

### 66. Runs with choices — *to evaluate*

- **Gives.** Claims for hosts whose answers we don't know: a write may work or fail, a cell may be granted or not.
- **Four different claims.** Every pair agrees. Each run of the output is a run that the input could have had. Each run of the
  input still can happen. Both. For an input that can give 0 or 1 and an output that always gives 0, the second holds and the
  third doesn't.
- **Where it can go wrong.** The input's choices may be picked to fit the output's. But then the two hosts have to be the *same*
  host, step by step, and not one chosen afterwards.
- **One yes for each step isn't one for the run** (*ran*). A host that may answer 0 or 1 to each of two questions gives 00, 01,
  10 and 11. One that chooses once gives 00 and 11: each bit is possible each time, and two runs are lost. So what has to be
  compared is the whole record (*proved*: "every record of the output is one of the input's" is the same as "its runs are among
  the input's", for a fixed body).
- **There is.** Regimes: which answers are allowed (#3687, #3910).
- **Smallest experiment.** Two binary choices, a pass that keeps both, one that loses one, and the four claims for each.
- **Depends on.** #3910.

### 67. A narrower regime, and back — *to evaluate*

- **Gives.** A check at run time may go if the regime rules out what it checks for.
- **Statement.** Each run that the narrow regime allows is a run that the wide one allows. The way back is false, and that's the
  point.
- **Where it can go wrong.** A regime that no real binding meets makes everything true. "All cells are granted" excludes the
  stock binding, which counts and ends somewhere. So each regime needs one real run in it.
- **There is.** The claim about runs and not about bindings: "in this run every cell was granted" (#3908).
- **Smallest experiment.** For each regime in use: one binding and one program that meet it, checked.
- **Depends on.** #3910.

## J. Numbers

The three relations below are **not** "the same". A theorem that uses one says so in its name, and no pass may use the second or
third where the first is asked.

### 68. Bit for bit — *first steps*

- **Gives.** The only relation under which a rewrite needs no permission.
- **What counts.** The order of operations, one rounding or two (`muladd`), `-0.0`, which `NaN`.
- **There is.** Proofs for one function at a time, such as `^` with an integer power (RFC 08's review). Our repaired Julia fixes
  one order for `sum` of floats (#3884, #3890).
- **Result** (*ran* over all 2^32 `Float32`). The addition `x + 0.0` changes `-0.0` and the 8,388,606 signalling NaNs, and
  nothing else.
- **And Julia's compiler makes this rewrite itself** (*ran*). Where it sees that x isn't `-0.0`, it leaves the addition out, and
  a signalling NaN stays one. So one number has two answers in one session: `7fc00001` where x can be anything, and `7f800001`
  where the last bit was just set, though it was set before. A loop over all numbers counted 1,048,575 changes instead of
  8,388,607. `x - 0.0` and `x * 1.0` always lose their operation (#4104). So "bit for bit" has to say *up to which NaN*, or code
  that we compile the same way isn't the same as itself.
- **Smallest experiment.** `x + 0.0 → x`: the rule, and the one input that refutes it.

### 69. Within a bound, and what many steps make of it — *to evaluate*

- **Gives.** Fast or short versions of numeric code, with a number that says how wrong they may be.
- **Statement.** If one step of G is within ε of one step of F, and F spreads two inputs by at most L, the errors follow
  `e(k+1) ≤ L·e(k) + ε`. For L > 1 that grows without limit.
- **Why it doesn't chain.** Within ε and again within ε gives within 2ε. A relation "close to" that forgets its number would,
  after enough passes, relate everything to everything.
- **Where it can go wrong.** The bound holds in a region. Both runs have to stay in it, and that is a claim of its own. A branch
  on `x < 0` can send two close values two ways.
- **Result** (*toy*, over exact numbers). If *both* runs stay in the region for all N steps, a start within d gives
  `error ≤ L^N·d + ε·(1 + L + … + L^(N-1))`. For a sum as a tree of height h, where each addition is right up to 1 part in 2^p:
  each result is within `h·M / (2^p - h)` of the exact sum, M being the sum of the sizes. Two trees: add the two bounds.
- **Smallest experiment.** #4049: one update rule, a bound for one step, and the bound for k steps by induction, over exact
  numbers.

### 70. A property of the science — *to evaluate*

- **Gives.** What a physicist asks: does the energy stay, does the planet keep its orbit?
- **Example.** An orbit computed in two ways. Both keep the energy to six digits. After a thousand rounds the planet is on the
  other side of the sun.
- **What it shows.** Such a property says something about each run, and nothing about the two together. For many uses that's
  enough, and then no proof about two runs is needed (1).
- **Result** (*ran*). Two turning points, one with a slightly wrong angle. Over 63,148 steps both keep the energy to 12 digits,
  and then they stand on opposite sides.
- **Smallest experiment.** Same as 69, with the quantity that the update keeps exactly, and a program that shows two runs with
  the same quantity at different places.
- **Depends on.** #4049.

### 71. Sums in another order, on many cores or a GPU — *to evaluate*

- **Gives.** `sum` in blocks.
- **For integers** the order doesn't matter (`Int64` wraps, and that's associative), so bit for bit holds. **For floats** it
  does: `(0.1 + 0.2) + 0.3` isn't `0.1 + (0.2 + 0.3)`.
- **There is.** Julia itself reorders `reduce(+, A)` at `-O2` (#3393). Research on Julia fragments as GPU kernels (#2335).
- **Result.** For integers two trees with the same leaves have the same sum (*toy*). For floats the order hangs on where the
  numbers lie. The same 1,024 `Float64` in our repaired build: in a `Vector` the sum is 1.0000000000001217, read out of bytes
  1.0000000000002272, and exact is 1.0000000000001137 (*ran*). The first order is at most 76 additions deep, the second 1,023.
  So a bound names the kind of array (#3890).
- **Not known.** What else a kernel needs: copies to the device and back, memory that several workers write, a failure in one of
  them.
- **Smallest experiment.** A sum as a tree: every tree gives the same for `Int64`, by proof; for `Float64` a bound that depends
  on the tree's depth.
- **Depends on.** 69, #2335.

### 108. An inexact answer that settles a question exactly — *first steps*

- **Gives.** A fast sum in another order may stand in `sum(v) < t`, and the program does exactly the same.
- **Example.** Two orders, and two answers:

  ```julia
  b = nextfloat(0x1p-53)
  ((1.0 + b) - 1.0 < eps(), (1.0 - 1.0) + b < eps())    # (false, true)
  ```

- **Statement.** Let x be the fast sum, y the ordinary one, and r a proved bound with `|x - y| ≤ r`. If `x + r < t`, the answer
  is yes. If `t + r ≤ x`, it's no. Between them the ordinary sum is computed. This gives the answer of `y < t` each time
  (*toy*).
- **How often it helps** (*ran* by the reading). On 3,073 thresholds for 1,024 numbers, using the fast sum as it is changed 475
  answers. With the bound 1,974 were settled, all as they should be, and the others took the ordinary way.
- **The other way round.** A tiny error can turn an answer over. A quotient of complex numbers was off by less than 2^-55, and
  `sqrt(-z)` of it by more than two thirds, on the wrong side of the cut (*ran*; #3901).
- **Where it can go wrong.** `x` gets out by another way. `x + r` is itself rounded. A NaN. Another kind of array, or a new
  method, has another order and so another r (53, 71).
- **Not known.** Whether r is cheap to know. If it costs as much as the ordinary sum, the theorem stays and the use doesn't pay.
- **Smallest experiment.** One method that prints nothing, changes nothing and answers yes or no. Both ends of the interval, a
  NaN, a method that changed. Count what is settled, and the time.
- **Depends on.** 69, 71, #3890.

## K. Tasks

Verne has no tasks yet. RFC 14 (#3022) has the stages. Here is what proofs about two runs would add.

### 72. From pairs of runs to sets of orders — *to evaluate*

- **Gives.** The claim that a pass has to meet once a program has several tasks.
- **Statement.** For each order that the output can run in, the input has an order in which it does the same.
- **Result.** `A` reads `x`, lets others run, and reads it again. `B` writes 1. A pass keeps the first read:

  | Order | Reads twice | Keeps the first |
  |---|---|---|
  | A A B | 0, 0 | 0, 0 |
  | A B A | 0, 1 | 0, 0 |
  | B A A | 1, 1 | 1, 1 |

  The new program gives nothing that the old one couldn't give. And yet in the order A B A it answers differently (*ran*).
- **So there are two claims.** *No new result*, for a tool that tries orders. *The same in each order*, for one that plays back
  a record. If "no new result" holds for every scheduler, however it chooses, the second holds too (*toy*).
- **The next statement can tell.** Let A ask for `a`'s address in its last turn, and B for `b`'s, and nobody looks at the
  answers. Later somebody asks for `a`'s again. In A A B it's the first region, in A B A the second. So the new 0, 0 from A B A
  has no old run that fits, unless one of the two was known before (*toy*). Results alone aren't enough: the state belongs to
  it.
- **One more place to switch** brings it back: if B may also run between A's second read and its question, an old run fits again
  (*toy*).
- **Not known.** Whether the input's order may depend on what comes later in the output's run. A real scheduler can't look
  ahead, so a claim that lets it isn't worth much.
- **Smallest experiment.** Two tasks with two steps each, all six orders, and the set of results before and after a pass.
- **Depends on.** #3024.

### 73. Which state belongs to whom — *to evaluate*

- **Gives.** The model that 72 needs: one shared heap and one binding; for each task its callers, its place, what it waits for.
- **Where it can go wrong.** Two complete machines side by side, each with its own heap. The one that goes on overwrites what
  the other did. The random numbers of a task belong to the task, too.
- **Not known.** At which moments another task may go on: only at a wait, or at each question to the binding as well. The pause
  of a listener must not become such a moment.
- **There is.** RFC 02 keeps handlers in frames and the caught exception in the task (#3768). A trial of two tasks on `main`'s
  machine, where a waiting task is a state without its heap (#3024).
- **A task that waits keeps the program it came from.** A caller in the list may say "body 0", the statement that runs now. If
  the next statement has begun meanwhile, 0 is another body. Bodies added at the end do no harm (*toy*; for #3024).
- **Also.** A wait may be invisible in one task's run and still open new orders for the others.
- **Smallest experiment.** #3024's.

### 74. A value kept across a wait — *to evaluate*

- **Gives.** The rule for passes: from one wait to the next everything holds as it stands; what was read before a wait may not
  be used after it.
- **Example.** One task reads `r.x`, waits, reads it again. Another writes in between. With both reads the answer is `(29, 31)`,
  with one read kept `(29, 29)`, and no order of the input gives that (*ran* in Julia).
- **When it may be kept.** If nobody else can write there: the cell never left the task, or a lock is held all the time, or the
  field is constant. Comparing a version number before and after doesn't do if the number can come round again.
- **Which statement is a wait** isn't written in the code. `put!` into a `Channel` without room lets the other task run, and
  gives `(0, 1)`. With room for one value it doesn't, and gives `(0, 0)` (*ran*).
- **What nobody else sees may change.** If a task's stretch from one wait to the next does the same outside from all related
  states, no order tells the difference, also when the run is cut (*toy*).
- **Smallest experiment.** #4046.

### 75. Which steps may change places — *first steps*

- **Gives.** Fewer orders to look at, in a test or in a proof.
- **There is.** In our small definition: steps of two threads can change places if neither touches what the other changes (RFC
  14; *proved* there). Two writers reach the same state in six orders with two different outputs, so equal states aren't enough.
- **Not known.** New cells: whoever makes one takes the next number, so two tasks that share nothing touch the same counter.
  With pairs (20) that's harmless, with maps it isn't.
- **Result** (*ran*). Three tasks with two turns each: 90 orders. Six are enough and give the same six results. If each turn
  also prints, all 90 are needed.
- **A trap.** A's and B's first steps may change places, so it seems enough to begin with A. But B's *second* step writes what
  A's first one reads, and the result `1, 1` is lost (*ran*).
- **When do two questions to the binding depend on each other?** (*toy*) Asking for a cell's address, and making a pointer from
  a number: exactly if the cell is new to the list and the number names the next free place. All other pairs can change places,
  as far as answers and later addresses go. The record still shows their order.
- **Smallest experiment.** Go through all orders of small programs once in full, once with the rule, and compare the results.
- **Depends on.** 73, 20.

### 76. Nobody waits for ever — *to evaluate*

- **Gives.** Claims such as "each task that can go on goes on some time".
- **Why it's separate.** All claims so far speak of what has happened. A scheduler that never lets the second task run makes no
  mistake in them.
- **Not known.** What Julia promises. RFC 14 promises no fairness. And whether "all tasks wait for each other" is an ending that
  the host sees.
- **Result** (*toy*; *ran*). `while x == 0; yield(); end`, and another task sets `x`. It ends under each scheduler that forgets
  nobody. If a pass keeps the first read, it never ends in the order A B A A …, though that one is fair. The results that can
  come out are the same, so "no new result" doesn't see it.
- **Smallest experiment.** Two tasks and a scheduler that forgets one: write down the weakest claim that refuses it.
- **Depends on.** 7, 72.

### 77. Channels and locks as one step — *to evaluate*

- **Gives.** A proof about a program that uses a `Channel` needn't open it up: `put!` and `take!` look as if they happened at
  one moment.
- **Where it can go wrong.** A task that's cancelled after the value was handed over. A wake-up that nobody hears. An answer
  that reaches the wrong task, or two.
- **Smallest experiment.** A channel for one value with one sender and one receiver: each value sent once is received once.
- **Depends on.** 73.

### 78. Threads — *to evaluate, far*

- **Gives.** Two cores at once.
- **Why it's far.** Steps no longer have one order. RFC 14 leaves it out.
- **What we do now.** We keep three things possible: a question belongs to a task; exchanges have an order that isn't mixed up
  with state; a proof says which facts have to hold while others run.
- **Smallest experiment.** None yet.

### 100. Whose clock says when something came in — *first steps*

- **Gives.** A record of a run with keys pressed, timers and messages can be played back, and we know on which programs.
- **Example.** A program looks once whether a message is there. The record says: it came at turn 1. If a pass or an engine
  leaves out one silent turn before the look, the look is at turn 0 and finds nothing. The answer was 1 and is 0.
- **Statement.** Two runs find the same for *every* record of arrival times exactly if they look at the same turn. If the record
  holds the *answers* instead, any number of silent turns may go (*toy*; and all small cases by running them).
- **Three ways.** Record the answers and not the times. Count the left-out turns as if they had run. Or say in the record which
  program and which engine it was made with, and refuse any other before the first effect.
- **Where it can go wrong.** An arrival *inside* a stretch that fast code does at once: a right count at the end doesn't say
  where it was. And turns of the listener, steps of a body and places in a record are three different counts.
- **There is.** RFC 14's plan has a record of what arrived and at which turn (stage 3); #2917 counts turns exactly.
- **Smallest experiment.** #4051: a program with one look, and one silent return more or less.
- **Depends on.** #3022, #2705.

## L. The walk and the tools

### 79. The same walk for four relations — *to evaluate*

- **Gives.** Versions, types, cells and "agree on what is read" (#3918) go through `eval` once and not four times.
- **Relation.** A parameter: what has to hold at a number of each kind.
- **A first try with types** (*ran*, on the first 40 lemmas of the walk for versions): 37 came out by the script, five of which
  move nothing, two by hand, and one is false for a map that's fixed beforehand (12). 35 came out with the same recipe for
  versions and for types, 15 of them with the same proof to the letter. Eleven helper laws were written by hand first.
- **A second sample, sorted by what a function does** (*ran*): of 12 that only read the tables of types 11 came out, of 7 that
  may add a type none. So the walk for types is one proof by hand over a map that grows, and the script drafts the readers
  (#4008).
- **Not known.** How much is really common. Going through the statements is. Three operations differ each time: `typeof`, `===`
  and `new`.
- **Smallest experiment.** These three for versions and for types, from one statement of the lemma. If they come out, go on; if
  only the frame is common, share only the frame.
- **Depends on.** #4038, #4008.

### 80. The script that writes it — *first steps*

- **Gives.** A new function in `eval` doesn't cost a morning in the walk.
- **Result** (*ran*, outside the build). AnTT accepts each lemma by itself, and also all four files with the 333 proofs put in
  and the rest by hand:

| File of the walk for versions | Lemmas | Accepted | With the script's own statement |
|---|---|---|---|
| `Renaming` | 145 | 139 | 135 |
| `EquivariantWrites` | 87 | 75 | 74 |
| `EquivariantCalls` | 126 | 104 | 93 |
| `EquivariantRun` | 30 | 15 | 15 |

- **What helped.** Not splitting cases: 209 attempts, no lemma more. Deeper hints gave 24, and names with their module 19.
- **What it costs.** With all 333, the lemmas of the four files take 2.6 times the checker's steps (35.0 million, by hand 13.6).
  One went from 1,580 steps to 5.4 million. Only 75 cost no more than by hand.
- **How to choose.** Sort by the difference in steps, and take proofs from the cheap end as long as the sum isn't above the old
  one. That keeps 305, 291 of them with the script's own statement, at 13.5 million steps. A function that only passes on its
  arguments uses the earlier lemma directly.
- **A second script,** written separately (*ran*, #4038): 256 of the 388, each with its own statement. The first one's 333 contain
  them all.
- **What's dear to check is also the first to break** (*ran*). The same files against `main` some hours later, with other
  definitions in `eval` and the same lemmas: the proofs by hand hold, and so do the 305. Of all 333 and of all 256 the same one
  stops, `s_kw_found-rn`, since `grind` reaches its limit. It's among the 28 that were too dear.
- **So its output is a first draft.** Keep a proof as a file in the tree if it's cheap to check. Where a definition changes and
  the proof stops, write that one by hand.
- **What stays by hand.** The law for one step, the induction over a run, and the table that says which argument is a version.
  That table was made with the existing walk in view.
- **Smallest experiment.** It's done (#4038). Next: its drafts for the readers of the type tables (#4008).

### 81. The rule for "then" and "catch" alone — *to evaluate*

- **Gives.** The two rules from which the lift is built, readable on one page: if two first parts end alike, the two second
  parts go on from there; a throw skips to the handler on both sides.
- **There is.** One known case to test it on: that the text printed before doesn't change a run (`Blind` in
  `eval/lemmas/Trace.antt`). The state's change there is a function, and the rule should give the old lemma back.
- **Also.** "Commutes with this one map" and "commutes with every map" are two claims. `Blind` is a third.
- **Smallest experiment.** `blind-bind` from the general rule. If it's no shorter, the general rule waits for a second use.
- **Depends on.** #3963.

### 82. Passes proved one statement at a time — *first steps*

- **Gives.** A person who writes a pass sees one goal: this statement, from two related states.
- **There is.** #3963's lift, with a passed parameter for each round of a loop.
- **Result.** The pass in 22 was written by somebody who didn't write the lift. The rule and its proof took 209 lines, its
  refutations 105, and the parts that a second pass can use 363: 199 for "an unchanged instruction does the same" and 164 for
  calls and `Passes`. The largest part was what unchanged code looks at: the size of the frame, ranges of handlers, places named
  in an ambiguity error.
- **Missing in the lift:** a place without a statement. Even an empty main program, changed in nothing, can't go through it
  (*proved*). → #4106.
- **Not known.** What the goals look like for somebody who didn't write the lift.
- **Also.** The lemma for one statement shouldn't mention the whole list of statements around it.
- **Smallest experiment.** #4036 with a second pass that folds `1 + 2` to 3 and uses the same 363 lines.

### 83. A proof that says what it cost — *first steps*

- **Gives.** Numbers instead of a feeling: did the common part save anything?
- **How.** Lines that are shared, lines for each use, time to check, lines that change when a statement kind is added. A shared
  part of size F pays after k uses if `F + k·m < k·b`, with m lines for each use and b without it.
- **Is it used?** Four counts for each pass, over the conformance programs and `Base`: places where it could fire, where the
  proof holds, that a program reaches, and how often they run. For the lost ones, why.
- **A first count** (*ran*): in 650 conformance programs as rc2 lowers them, 8,312 results of 87,484 instructions are unused. 31
  of these are literals or copies, and 8,266 are calls, 5,591 of them definitions of methods. So a pass on dead results has work
  only after other passes, and with an analysis that knows silent calls.
- **First numbers** (*ran*): the pass of entry 22 has 677 lines of proof, and checking them from nothing against `eval` as it is
  took about 90 seconds.
- **What else the time could buy.** Next to a stronger theorem stands an analysis that shows "doesn't throw" for more bodies
  (#3914). The counts say which one brings more.
- **Before a pass is switched on.** The program goes through it in the binary that we ship; misses are counted; the time is
  known; and when in doubt the old code runs.
- **Also.** A goal to aim at: the second pass of a kind costs a fifth of the first.
- **Smallest experiment.** The table for #4036, the walk for versions, and #3963, each time with the time for a check from
  nothing. Before the walk for cells: how many places in the conformance programs have a cell that could go. One fast method of
  #2922, proved in three ways: by running through all shapes that the state can have, by two facts about one run each, and by a
  pair of runs. Then the same three programs, a dead builtin, a dead cell and a search with an unknown `p`, by each way that the
  map names: running it, one fact that all bodies keep, the first run as a fixed value (1), a pair program (93), step by step
  (#3963), and a relation that counts steps (85). A search that finds no counterexample goes into the table as a test and not as
  a proof.
- **Depends on.** #4036.

### 84. Planted mistakes for relations — *to evaluate*

- **Gives.** A relation that relates too much proves anything. For each clause: a pass that's wrong only there, and a proof that
  has to fail.
- **Examples.** Drop a global's write in front of 7. Start the output's count of cells at a wrong place, and no two states are
  related: then every claim is true and empty. Drop a print in front of an endless loop.
- **For each clause that a claim meets:** one real run that meets it, and the smallest program with which we tried to break it.
  A premise that nobody checks keeps a result in the trial stage.
- **There is.** Some of these on #3908's branch, five in our toy. #1734 collects such ideas for the evaluators.
- **Also.** Two writes in the other order, with records of the same length. A dropped print that nobody has to explain.
- **Smallest experiment.** One for each clause of #3908's definition, and one real pair of states that meets all clauses.
- **Depends on.** #3908.

### 105. The walk, one kind of statement after another — *to evaluate*

- **Gives.** Useful theorems before the whole walk is there, and an early look at the hard places.
- **The order.** Read a field and return. Write, with two names for one cell. A branch on `===`. One call inside, with its
  return. A handler. A loop.
- **Statement.** At each step: all code that uses only these kinds does the same from related states.
- **Not known.** Whether the lemma of one step survives the next one, or has to be stated again.
- **Smallest experiment.** The branch on `===`, once with one cell on both sides and once with two. Then the same behind one
  call.
- **Depends on.** #3915, #3963.

## M. Theory that we may need

### 85. A relation that counts steps — *to evaluate*

- **Gives.** "These two *functions* are the same", where the functions are stored in cells, call themselves, or come from
  different sources.
- **Why the count.** "Related functions give related results on related arguments" runs in a circle once a function can be
  stored in the state that it's called with. Related *for n more steps* doesn't.
- **There is.** The lift goes by the depth of calls and the number of steps already (#3963). That covers methods in the table.
- **Not known.** Whether Verne's steps can be the count, or whether the count has to be one of its own.
- **When we'd need it.** A method written by hand and proved apart from the programs that call it; closures in cells.
- **Smallest experiment.** In our toy: a cell that holds a function, and a pass on that function.
- **Depends on.** 50.

### 86. States that change by a rule, over time — *to evaluate*

- **Gives.** Relations that say more than "matched cells hold matched values": *this cell is private until it's handed out; this
  counter only goes up; this buffer is full from here on.*
- **Example.** A `Dict` that is built inside a function and then returned.
- **Relation.** A map plus a small automaton for each group of cells. A later state may go on along its arrows and never back.
- **There is.** The smallest case: a map that grows (10), and a cell that's gone for good.
- **Smallest experiment.** One cell with two states, private and shared, and a write that's allowed only in the first.
- **Depends on.** 10, 52.

### 87. A private cell that nobody can see — *to evaluate*

- **Gives.** Reasoning about one cell without the rest of the heap.
- **There is.** For one write: another cell is either the same one, and both reads see the write, or a different one, and
  neither does (`===` under a map, #3909).
- **Not known.** "Nobody can see it" in Julia. A number can become a pointer. The binding may have been shown the cell. The
  count of cells is shared by all.
- **Smallest experiment.** Which rows of the table (#4037) can reach a cell that no value in the program holds? With #4000 perhaps
  none.
- **Depends on.** #4037, #4000.

### 88. The best possible relation — *to evaluate*

- **Gives.** A measure for ours. Two parts that no surrounding program can tell apart are as related as can be. Any relation
  that we use is inside that one.
- **Not known.** How much we give away. A part that is right and that our rule refuses shows it.
- **A known trick, and its danger.** Call a surrounding *good* if it accepts every related pair, and two parts related if all
  good surroundings accept them. That's handy for throws. But if "good" already assumes the claim, the proof runs in a circle.
- **What it isn't.** A plan to prove that nothing is given away. That's much harder, and no pass needs it.
- **Also.** From "related" to "nobody can tell" takes a proof that every surrounding keeps the relation. Equal output in tests
  doesn't replace it.
- **Smallest experiment.** In our toy with two cells and three statements: go through all surroundings and compare with the
  relation.
- **Depends on.** 3.

### 89. A program as a tree of questions — *to evaluate*

- **Gives.** One object that has *all* runs in it: at each question a branch for each answer. Engines, bindings and choices are
  then readings of one tree.
- **There is.** The log of one run, which is one path. The other branches aren't in it.
- **Not known.** Whether it would make any proof here shorter. `eval` as it is computes; a tree would be a second description.
- **Smallest experiment.** `if x; println(1); end; 7` as a tree, and the lemma that following it with a binding gives the log
  that we have.
- **Depends on.** 62.

### 90. Runs of any length, treated as one endless object — *to evaluate*

- **Gives.** Claims about programs that never end, without "for each number of steps".
- **Why we don't now.** Cut runs with a map that grows do for all we have. An argument that may wait for ever proves too much:
  one side does nothing, and the other prints.
- **Smallest experiment.** The endless loop of #4040 in both ways.
- **Depends on.** 7, 89.

### 91. Two facts lose what one fact about both keeps — *to evaluate*

- **Gives.** A warning for each analysis (#3914). For `a = p(x); b = p(x)` it finds "a is true or false" and "b is true or
  false". What a pass needs is "a and b are equal", and that's in neither.
- **Relation.** One bit about the pair.
- **Smallest experiment.** Add "the same as slot 3" to the facts that the analysis may keep, and see which of `Base`'s bodies it
  helps.
- **Depends on.** #3914.

### 92. The laws of relations, written down once — *to evaluate*

- **Gives.** Which steps always hold, so that nobody proves them per pass: following one relation by another; using a stronger
  start and a weaker end; turning a relation round (it doesn't hold for passes); a function as a relation.
- **Not known.** How much of that fits into AnTT without more axioms, and whether `path` equalities give some of it for free.
  AnTT can carry a proof along a renaming by itself if the renaming hits every number on both sides. A dropped cell is just the
  case where it doesn't.
- **Also.** One fact on bodies with a tag is the same as one fact for each body only if the tag and the start stay in it.
  Relations live one level below the claims that speak of all bindings. Say it once, where they are defined. What may be true
  going forward and what is needed going backward are two halves of one rule.
- **Smallest experiment.** The four laws for the relation of the RFC, on one page. Keep those that a proof uses.
- **Depends on.** 81.

### 93. Two programs as one that runs both — *to evaluate*

- **Gives.** The lift for one run (#3925) would do for two. The pair of programs is one program with two states.
- **Example.** `r = C(2); r.x` beside itself, one side with a dead cell in front.
- **Not known.** The work moves to building the pair and to showing that each half is a real run. For unchanged code the pair is
  trivial, and for a changed statement it's by hand anyway.
- **Also.** The pair of runs and the reasons exist in the proof only. The program that runs carries neither.
- **Smallest experiment.** Write #3963's lift as an instance of #3925's with a pair of states. If that's shorter than #3963's
  own 900 lines, keep it.
- **Depends on.** #3925, #3963.

## N. Further uses

Five that came up while this page was written. Nobody has tried them.

### 94. What an answer doesn't depend on — *to evaluate*

- **Gives.** "The result is the same whatever the seed, the date, the order of a `Dict` or the number of cores is." That is what
  people mean when a computation can be repeated.
- **Relation.** One program, two states that differ only in this one thing. `consistent` (#3918) is the case where nothing but
  the arguments counts. The same claim with a secret in this place says that nothing leaks.
- **Not known.** How often it's true as it stands. A sum over a `Dict` of floats does depend on the order.
- **Smallest experiment.** A function that adds up the `Int` values of a small table, for two orders of its slots. Then with
  floats, as the counterexample.
- **Depends on.** #3918, 63.

### 95. How an answer follows a change of its input — *to evaluate*

- **Gives.** Laws that speak of two calls: `sort` of a shuffled vector gives the same; a larger input gives no smaller result;
  `hash` agrees where `isequal` does.
- **Relation.** The inputs are related in a chosen way, and so are the results. No number of a cell has to be involved.
- **There is.** Nothing of this form that we know of.
- **Not known.** Which of them follow from a contract for one call (1). Most should.
- **Smallest experiment.** `max(a, b)` against `max(b, a)`, for `Int64` and for floats with `NaN` and `-0.0`, from the contract
  alone.
- **Depends on.** 1, #3704.

### 96. An older and a newer `eval` — *to evaluate*

- **Gives.** A change of `eval` that is meant to change nothing is proved to change nothing. Old lemmas move over.
- **Example.** A new field in the state, or cells found through slots (#3669).
- **Relation.** Old states beside new ones, usually by a function that forgets the new field. The two run the same program.
- **Not known.** Whether the old definition can stay in the build long enough to be compared.
- **Smallest experiment.** For #3669: today's reading, writing and making of cells against the ones through slots, for a binding
  that counts.
- **Depends on.** 20, 92.

### 97. One text, lowered in two ways — *to evaluate*

- **Gives.** Verne's lowering against Julia's own, or a new lowering against the old one, for the same source.
- **Relation.** Different places, slots and temporary results (15), the same exchanges and the same end.
- **There is.** The comparison by output, over the conformance programs.
- **Not known.** Whether code from Julia's own lowering can be read into Verne's form. If so, a checker (40) could take the
  pairs one by one, and wouldn't need a proof about lowering.
- **Smallest experiment.** One function with an `if` and a `for`: both forms by hand, and the table of places between them.
- **Depends on.** 15, 40, 44.

### 98. A state that was written to a file and read back — *to evaluate*

- **Gives.** A session that starts from a stored state does what one from nothing does. With that, start-up can be fast.
- **Relation.** The two states hold the same, with cells and types in another order, and the second one lacks what nobody can
  reach (21).
- **Not known.** What in a state belongs to the process and may not be stored: the host's handles, addresses, the time.
- **Smallest experiment.** Write a state with one method and one cell, read it back, and run one command in both.
- **Depends on.** 12, 21, 55.

## What isn't first, and why

Everything here has an entry above. We looked at the order and don't start with these. The reason is about the order, and no
entry is closed by it.

| Idea | Why not first | What comes before it |
|---|---|---|
| A logic for any two programs (81, 85, 92) | no pass on the list needs it; all our pairs come from a rewrite | #4036, which shows what's missing |
| A relation that counts steps (85) | the lift covers methods in the table | a method that's proved apart from its callers |
| Pairs instead of maps (20) | maps give equations, and the script lives on those | #3669, or a pass that changes the order of cells |
| Holes (18) | addresses are decided the other way | #4000 not working |
| A checker for proposals (40, 41) | it has the lemmas of the passes inside it | two passes that share lemmas |
| Fast code first (32, 47) | speed waits until the language is complete (ADR 0011) | #2922's own steps |
| Tasks (72–77) | Verne has none | #3022, #3024 |
| Numbers within a bound (69–71) | no pass changes a float today | a pass or a kernel that wants to |
| A new engine for proofs, or trees (89, 90) | a second description of `eval` | a proof that the first one can't carry |
| Changing the engine inside a run (36) | RFC 02 decided against it | a JIT |

## What others have done

One line for each: what we'd look for there. A theorem's number means that it was looked up for this page; those marked with a
star were checked twice. A line without a number is a place to look. Nobody should build on a line without reading the work.

**What we take from them, and where each one stops for us**

| Our question | The closest result | Where it stops |
|---|---|---|
| A dropped cell (10, 11) | CompCert's `Memory`: maps of memory go along when only one side gets a block | it hides no exchange, and we tell the binding of each new cell |
| Runs that are cut or endless (6, 7, 44) | Tan and others: an endless run is the limit of what longer and longer cuts have told | tells an endless silent loop from an ending only by a separate proof |
| A second command (5, 37) | CompCertO, Cor. 3.9: parts put together under conventions that fit | the state between two commands, and a second one that never ends |
| An unknown function (50, 85) | Dreyer, Ahmed, Birkedal: related arguments in every state that may come later | the counted steps are a device of the proof and not the machine's |
| Two versions of a method (14, 47, 54) | Belyakova and others, Th. 4.10*: optimizing under a fixed table keeps the result | a core language without effects such as ours |
| Two orders of questions (17, 75) | Flanagan, Godefroid, Th. 1: fewer orders where steps are independent | two first questions for an address aren't |
| Which bindings can change what we see (62–67) | Zakowski and others 2021, Th. 5.9*: one interpreter stands among those that the meaning allows | says nothing about each answer it could give |

**Two programs at once**

- Benton, *Simple relational correctness proofs for static analyses and program transformations* (2004): passes proved from what
  an analysis knows; the closest to decision 1. Its rule for a dead assignment needs only that nobody asks for the target; ours
  also has to rule out a throw and an exchange (22, 29).
- Barthe, Crespo, Kunz, *Relational verification using product programs* (2011): entry 93, and one side moving alone (44). Prop.
  5 is for pairs that end.
- Nagasamudram, Naumann, *Alignment completeness for relational Hoare logics* (2021), and Nagasamudram, Banerjee, Naumann,
  *Alignment complete relational Hoare logics for some and all* (2023; in full 2025): what pairings can't express; "for all"
  against "there is" (66). Th. 13* of the first lets one side go round alone.
- Maillard, Hriţcu, Rivas, Van Muylder, *The next 700 relational program logics* (2020): rules for "then" with state, throwing
  and logs (81). Th. 1* wants the effects of both sides to change places, which a shared binding breaks.
- Grimm and others, *A monadic framework for relational verification* (2018): two runs as plain values inside a proof (93), with
  a limit of steps in §3.3*.
- Clarkson, Schneider, *Hyperproperties* (2010): which claims are about sets of runs (66, 72).

**Compilers**

- CompCert, `Smallstep` and `Memory` (Leroy and others): one side moves alone with a number that falls (44); maps of memory that
  grow, with dropped blocks (10, 11).
- Song and others, *CompCertM* (2020), and Koenig, Shao, *CompCertO* (2021): parts with open calls to each other (4, 50, 52).
- Mullen, Zuniga, Tatlock, Grossman, *Verified peephole optimizations for CompCert* (2016): small rules and one engine (42).
  Only rules that keep the length, without calls and returns.
- Tristan, Leroy, *Formal verification of translation validators* (2008): the proved checker (39, 40), for runs that end.
- Rideau, Leroy, *Validating register allocation and spilling* (2010): a proposal nobody trusts and a small checker (39, 40).
- Leroy, Blazy, *Formal verification of a C-like memory model* (2008): which laws of memory a map of blocks needs (10, 11, 17).
- Lopes, Lee, Hur, Liu, Regehr, *Alive2* (2021): how a refusal is told apart from "don't know" (41, 45). Loops up to a bound.
- Kumar, Myreen, Norrish, Owens, *CakeML* (2014): a whole session, limits, and runs that never end (6, 7, 37).
- Tan and others, *The verified CakeML compiler backend* (2019): an endless run by its cuts (7, 44).

**State and unknown code**

- Atkey, Ghani, Johann, *A relationally parametric model of dependent type theory* (2014): relations as a meaning of types (92).
- Ahmed, Dreyer, Rossberg, *State-dependent representation independence* (2009): rules for states over time (86).
- Reynolds, *Separation logic* (2002), and Yang, *Relational separation logic* (2007): one cell without the rest (87). Th. 9 of
  the second: also where the host chooses the number.
- Dreyer, Ahmed, Birkedal, *Logical step-indexed logical relations* (2011): unknown functions (50, 85).
- Appel, McAllester, *An indexed model of recursive types* (2001): why counting steps breaks the circle (85).
- Frumin, Krebbers, Birkedal, *ReLoC* (2018, 2021): the same for tasks and shared cells (77, 85).

**Questions, choices, endless runs**

- Xia and others, *Interaction trees* (2020): entry 89.
- Chappe, He, Henrio, Zakowski, Zdancewic, *Choice trees* (2023): choices beside questions (66, 89).
- Zakowski, He, Hur, Zdancewic, *An equational theory for weak bisimulation via generalized parameterized coinduction* (2020):
  silent steps in endless runs (90).
- Zakowski and others, *Modular, compositional, and executable formal semantics for LLVM IR* (2021): a definition that runs and
  is proved about, in layers (35, 89).
- Abadi, Lamport, *The existence of refinement mappings* (1991): when a map between states is enough, and what to add if not
  (35).

**Julia, analysis, reuse**

- Belyakova and others, *World age in Julia* (2020): what a call may see after a new method (14, 54).
- Pelenitsyn and others, *Type stability in Julia* (2021): why a known result type says nothing about the calls inside (24, 53).
  Th. 4.16*: compiling ahead keeps the final state.
- Julia's developer notes on functions and method tables: what a stored choice of a method contains, and that it says nothing
  about effects (47, 53).
- Julia's manual on `Base.@assume_effects`, world age and multi-threading: what Julia itself promises (24, 25, 78).
- Cousot, Cousot, *Abstract interpretation* (1977): forward facts and backward needs (29, 91).
- Delmas, Miné, *Analysis of software patches using numerical abstract interpretation* (2019): how far two versions of a program
  can differ (58, 69).
- von Oheimb, *Information flow control revisited* (2004): leaving exchanges out twice is the same as once (3, 9).
- Hammer, Phang, Hicks, Foster, *Adapton* (2014): what has to be computed again after a change (53, 55).
- Futamura, *Partial evaluation of computation process* (1971): programs with known inputs (38).
- Willsey and others, *egg* (2021): many equal programs at once (43).

**Tasks and numbers**

- Herlihy, Wing, *Linearizability* (1990): entry 77.
- Tassarotti, Jung, Harper, *A higher-order logic for concurrent termination-preserving refinement* (2017): nobody waits for
  ever (76).
- Jones, rely and guarantee (1983 and later): what a waiting task may count on (74).
- Flanagan, Godefroid, *Dynamic partial-order reduction* (2005): fewer orders (75).
- Becker and others, *FloVer* (2018): checked bounds for rounding (69).
