# RFC 10: The definition is the compiler

> **Verdict: pending review.** Second version, 2026-12-27, against `main` at `df4811234`. It replaces
> [the first](https://github.com/crutcher/verne/blob/df4811234/docs/frontier/rfcs/10-performance-runway.md),
> whose stage 0 is [done](../../design/speed.md) and whose stage 1 is #1175. Tracking issue: #2907.

*Julia means 1.14.0-rc1. **Proved** means checked by AnTT or Rattle, without holes or added axioms; **ran** means
compared or measured. † means that only its author has checked it; ‡ that it isn't pushed yet, so there is no link.*

## The idea

Verne already writes down what one step of a Julia program does: `move` in [`EvalIr.antt`][move]. For a fixed method
most of such a step is known beforehand: which statement comes next, what `+` names, which method a call chooses.
A script works all that out ahead of time. What's left, arithmetic, branches and the new state, is the compiled
method. We call this *melting* (the usual name is partial evaluation). The script needn't be trusted: a proved
checker can accept or refuse each result. So **one definition gives both the meaning and the fast code**. (The script
behind the times below still has three operations on numbers by hand; the one whose graphs are checked has none.)

This is the summing loop, from [`programs.jl`][progs]:

```julia
while n > 0          # one trip is 24 steps of the research definition, each of
    r += n           # which looks up its statement, names, method and operands
    n -= 1
end
```

And this is what [a script made of it][sink], with the registers renamed:

```rust
if (0u64 as i64) < (n as i64) {
    if left < 24 { /* write the state down, take `left` single steps, stop */ }
    left -= 24;
    r = r.wrapping_add(n);
    n = n.wrapping_add(18446744073709551615u64);
    continue;
}
```

That is a result on our research definition of Julia (#2239), not on `main`'s, and this code ran but isn't proved. A plainer version of it [is][rattlefn].
The upside is large: fast code that is right because the definition says so, for every method that melts. How many
will is open.

## What we ask

Accepting this merges nothing. Three answers let us go on:

1. Is the lemma of step 1 (#2917: 139 lines, no running code) welcome in `eval`?
2. [ADR 0011][adr] puts speed work after the language features. May we build steps 2 and 3 in Float before that?
3. Is "after dispatch, in the machine's listener" the right place to enter fast code?

## The contract

`main`'s machine can already stop after any number of turns, and [`s_listen_with`][listen] says in which state. Fast
code must not change that. So it enters **after** Julia's ordinary dispatch has chosen the method and pushed its
frame, and a user's own method of `>` is found as always. A piece of fast code is a *row* in a table. Asked in a
state, a row does one of two things:

- **Decline.** Nothing has happened, and the interpreter takes one ordinary turn.
- **Hit:** a count `k` and a new state. `k` is at least 1 and at most the turns left. The state is the *whole*
  `State` after `k` ordinary turns, fuel and world included. After each of these turns the run is still going, no
  foreign call waits, and the trace is empty, so the listener wouldn't have paused.

| The run stops because | Who deals with it |
|---|---|
| the budget ends inside a stretch | the row counts trips down and hands over a whole state, or declines |
| something is printed, or a foreign call waits | the interpreter; the row ends before it |
| an uncaught error or the end of the program | the interpreter |
| a method was redefined | the row's guard fails, and it declines |
| `try` (#2091), or fuel shared by all calls (#664) | not covered: if they change the state, the lemma is restated |

**Isn't an exact count too strict?** The first version said that contracts should observe behaviour, not internals.
We keep that for new contracts. But `main` already promises to pause after `n` turns ([`eval.pause`][pause]), so this
adds no promise. In a long loop it costs one test and one subtraction a trip.

**The lemma that carries it** (#2917, open; it builds and its full test passed), over `main`'s own machine. `Sound sc` is the contract above, for a table `sc`:

```antt
listen_by-agrees : … → Sound lim ci bs sc → … → listen_by lim ci bs sc fa n st s ≡ s_listen_with fa n lim ci bs st s
```

So with sound rows the listener answers as before, for every state, budget and foreign binding.

## From Julia's text to the answer

Two warnings. Most of our evidence is about the definition that doesn't ship; `main` needs the right-hand column. And
**what is proved isn't what was timed.** [One script][proved] now makes graphs for many methods and the evidence for the
checker too, but the times below belong to older code, without a proof.

| Link | Research definition | `main`'s `EvalIr` |
|---|---|---|
| Julia's text → statements | trusted: Julia lowers, a script exports | tested; [not proved for method bodies][ledger] |
| the definition is Julia | tested: [of 1,163 programs][trunk] 716 end as in Julia, 5 differ, 442 stop | tested: the conformance programs |
| one step → a program that can melt | [proved][C56], for an older version | [proved][main] for the whole of `move`: when the translated code finishes, it has made the same move |
| that program → a graph of blocks | [proved][proof] for each graph that the checker accepts: [25 of 30 methods by lot][proved], blind, up to the last move | the same theorem, for five small examples. That the checker saw the graph in the theorem is trusted, on both sides |
| graph → Rattle code | [proved][rattlefn] for eight small methods on numbers, for every budget and argument. That the checker saw the same graph is trusted. The code that was timed only ran: [1,108 stops compared][sink] | nothing |
| Rattle code → executable | Rattle's own verdict and trusted base | the same |
| a running state is one that the row fits | [proved for one call][redefine]; a guard for any graph, [proved][driver] but not yet in Rattle | no guard for a graph. One written by hand for `x + 1` is [proved][main] for any process in which `Main` has no `+` of its own |
| enter, leave, go on | [proved][driver]: same states, counts and pauses, for every graph that the checker accepts, and [for the eight functions][rattlefn]. Rows are used only with one thread that waits for nothing, after all input is read | [proved][main] for every accepted graph, and [for sound rows][lemma] |

**Three gaps matter most:** a guard in Rattle that recognises a running state, with the code that reads the arguments out
and writes the new state back; Rattle code for graphs that write to memory; and graphs of `main`'s step that hold with
`Base` loaded.

`main`'s five examples are `x + 1`, a sum, a call, a loop over a tuple, and `x + 1` in the table of methods that the
prelude leaves. [The theorem][main] is about `EvalIr` at `df4811234` and covers every state and budget, but it holds
for any way to look a graph up, also one that never finds any. The five graphs fix a nearly empty process, so no
state of a real run with the prelude fits one.

## What the numbers say

All are from a shared, mostly busy machine, and from the research definition. **None of the code timed here is proved.**

| Question | Answer | Limits |
|---|---|---|
| How many methods melt, chosen by lot and unseen? | [25 of 30][wide], all but the last move | 19 of them return Julia's answer on at least half of the inputs. Nine are two to four moves long, three have a loop, one goes over a vector. The lot had quotas: no share of `Base` |
| The same, with graphs that the proved checker accepts? | [25 of 30][proved] others, all but the last move | 22 return on at least half of the inputs. Half make 18 moves or fewer; six can loop, four of these over a vector. Three throw on some input where Julia returns, because our image lacks methods. Nothing timed |
| Loops over vectors? | 6 of 20; with repairs, 10 of 20 others; 12 with a longer limit of moves †‡ | tested on eight inputs each, nothing proved or timed |
| Work per trip of such a loop? | `_foldl_impl` from 3,912 to 244 instructions, `clamp!` from 7,333 to 520 †‡ | counted, not timed |
| A million trips of the sum? | [262 µs][sink]. Plain Rattle 203, `julia -O1` 340 | **`julia -O2`, the default: some 2 ns.** It finds the formula |
| One short call from outside, 13 functions? | [94 to 501 ns][base], `julia -O2` 1.8 to 3.2 | four fifths go into writing the state, twice. Written once, and with the chosen method remembered: 55 to 264 |
| A loop with its calls, melted as one? | [20 and 25 ns][base], `julia -O2` 9.5 and 2.9 | two loops of 8 to 16 trips; only the answer is written |
| How long does the check take? | ten methods in 3.5 s, the largest in 0.6 s †‡ | AnTT alone took [274 s and 13 GB][proof] for that one, on a quieter machine |

**So single short calls are the wrong place, and stretches with their calls are the right one:** between a melted
caller and what it calls, no state is written.

**What Julia does better.** `-O2` replaces loops by formulas, which we can't while we count turns trip by trip. It
removes needless bounds checks and knows far more machine code. We won't beat Julia this way.

**What's missing is the comparison that matters here:** against Verne's interpreter. There 400,000 calls of a small
function take [0.72 s][2847], or 1.8 µs for a call with its trip of the loop. A row saves only the turns of the body;
dispatch and the push stay. So we expect little from a row for one short method, and much from a loop (a guess).
**[Open number: one row against the interpreter, on `main`. Step 3 gives it.]**

## The way into `main`

Two things come first, both on their way: the machine as the default (decided in #2847, open as #2882) and the switch
to `XCode` (#2413). The row for `>` also needs #2730. Rows help only runs through the listener, as `verne`'s are;
`s_run_with` has a loop of its own and stays as it is.

| Step | Useful by itself | Costs you | To take it back |
|---|---|---|---|
| **1. The lemma,** #2917 | says what any fast path in the machine owes | 139 lines of AnTT to read, a few changed at the `XCode` switch (guess). Nothing runs | delete one file |
| **2. The hook, with an empty table** | a tested place for proved replacements | 100 to 200 lines in `eval` (guess), one test per turn, and the table as an argument on the way from `cli` through `lower`. `s_listen_with`'s contract stays word for word | empty table = today's code |
| **3. Two rows by hand:** the sum loop, then `>` on `Int64` | the loop, whose theorem exists, shows the speed. `>`, once it's Julia's source again (#2730), shows whether a guard holds with `Base` loaded | 200 to 500 lines each (guess), outside `main` until the numbers are in | remove the rows |
| **4. Rows from the script** | no proof by hand per method, so a change of `move` means running it again | the checker: 1,600 lines of Rattle, specs and proofs, resting on 4,300 lines of AnTT. For each method 120 to 790 printed lines of Rattle and proof (the [eight][rattlefn] that exist, for the research definition). Printing for `main`'s step: not written, size unknown. Generated files in the build | remove the rows; the checker can stay outside |
| **5. Loops, then vectors** | the first programs where it should show | `Vector` on `main` (#2060). Size unknown | the same |

**Build time.** We have no figure for `main` **[open number: steps 2 and 3 measure it]**. In a research build, adding
one method to an interpreter took 122 to 179 s of Rattle and linking †‡. So rows would sit in a crate of their own, built
only when they change. If presubmit gets more than a minute longer, we stop and say so.

**Upkeep.** From `e3caf81f5` to `df4811234`, one day, `EvalIr.antt` gained 715 lines and lost 302. Rows by hand
would break under that, so step 3 stays at two. A generated row that no longer checks is left out: the
program gets slower, not wrong. Until step 4 works we repair the rows, not you.

**Whose programs get faster?** Rattle can't [run code made at run time][rattle]. So rows are for code known when
`verne` is built: the methods of `Base` that `main` takes back into Julia source (#2065). A user's own functions
would need a `verne build FILE` and Rattle installed: later, and not promised here.

## Alternatives

| Instead | It wins when | It loses when |
|---|---|---|
| **Fast paths by hand,** as today's stand-ins | there are few, and small. `!=` took 13 lines of proof by hand (#2703) | they bypass a method that the user defined, or there are many |
| **A script that writes Rattle straight from Julia's lowered form,** with a theorem for each method | numbers without objects. It exists: [15 `Int64` methods][C37], proved down to Rattle, `gcd` in 41 to 59 ns (`julia -O1` 56 to 67) | 1,215 lines by hand for 15 methods, with rules of their own for loops and products. It gives answers, not states after `k` turns |
| **One faster interpreter** | code runs once, calls are short, nobody has Rattle. It helps every program | long loops: it still reads each statement each time |
| **Rewrites inside `XCode`** (#1695, #1711) | the result is still `XCode`, as with inlining | the interpreter's cost per statement stays. They combine: melting takes whatever `XCode` it gets |
| **A proof per method in AnTT,** without a checker | there are one or two rows (step 3) | graphs are large: 274 s for one, above |
| **A trusted optimizer,** such as LLVM | only speed counts | its mistakes become wrong answers under a proved name. And Julia is that already |

A faster interpreter should come anyway: resolving names before a loop runs is [the next step there][speed], and if that
is enough, we need fewer rows. Step 3 compares both on the same programs.

A quick search found no machine-checked compiler made this way. [weval] does it without a proof, for interpreters in
WebAssembly, and reports 2.17 times on a JavaScript one. So melting alone is no miracle.

## Risks, and what shows them early

| Risk | Shown by |
|---|---|
| **The guard eats the gain.** A look at a prepared table takes [about 2 ns][redefine], but nothing fills the table at run time. The general guard [visits][driver] 57 to 69 values if state and row share the definitions in memory, 128,000 to 145,000 if not | step 3: a million calls of `>`, with and without the row |
| **`main`'s graphs fit no real state.** Its step of 3,009 definitions is [translated, with proof][main], but the graphs made from it hold for a nearly empty process | a graph entered from a state that the prelude really leaves **[not tried]** |
| **Only small methods melt.** In the [last blind draw][proved] 25 of 30 graphs were accepted and got to the last move, but most are short. Tests on unknown objects, and too many cases, stop three of the rest | the next draw, from methods that programs spend their time in **[not tried]** |
| **Rows that never hit.** Right code may do nothing at all | a test for each row that fails when the table is emptied |
| **The definition is wrong,** and the fast code with it | conformance runs against Julia, as today |

A low number tells us what to improve next. It doesn't end the research, and puts nothing into `main`.

## Open questions

| Question | Who decides |
|---|---|
| The three under *What we ask* | the maintainer |
| May proved rows stand beside Julia's source for `Base`, where stand-ins would be deleted? | the maintainer, on #2065 |
| Which of the two definitions is Julia (#2239)? Steps 1 to 3 use `main`'s | both sides, later |
| Prove the printer to Rattle once, or let Rattle check each function? The second [works for eight][rattlefn] | RFC 10's authors |
| Does a row survive an unrelated definition? At first, any change switches it off | RFC 10's authors, with #1553 |
| May a host give up exact pauses, for more speed? | the maintainer, with RFC 03 |

[move]: https://github.com/crutcher/verne/blob/df4811234/crates/verne/eval/specs/EvalIr.antt#L1335
[listen]: https://github.com/crutcher/verne/blob/df4811234/crates/verne/eval/specs/EvalIr.antt#L1422
[pause]: https://github.com/crutcher/verne/blob/df4811234/crates/verne/eval/PROOFS.md?plain=1#L79
[ledger]: https://github.com/crutcher/verne/blob/df4811234/docs/PROOFS.md?plain=1#L12
[lemma]: https://github.com/crutcher/verne/blob/54e086bac2bea9fda61d7a346f78e02440cb082d/crates/verne/eval/lemmas/Shortcut.antt
[progs]: https://github.com/crutcher/verne/blob/7c16542c3/docs/frontier/rfc02/unknown-inputs/programs.jl#L5
[trunk]: https://github.com/crutcher/verne/blob/7c16542c3/docs/frontier/rfc02/README.md#what-is-sure-and-what-isnt
[wide]: https://github.com/crutcher/verne/blob/7c16542c3/docs/frontier/rfc02/melt/README.md#thirty-more-with-a-wider-script
[sink]: https://github.com/crutcher/verne/blob/7c16542c3/docs/frontier/rfc02/melt-sink/README.md
[base]: https://github.com/crutcher/verne/blob/7c16542c3/docs/frontier/rfc02/melt-base/README.md
[main]: https://github.com/crutcher/verne/blob/e036bf03b/docs/frontier/rfc02/melt-main/README.md
[driver]: https://github.com/crutcher/verne/blob/e036bf03b/docs/frontier/rfc02/melt-proof/README.md
[rattlefn]: https://github.com/crutcher/verne/blob/9a1d5fc22/docs/frontier/rfc02/melt-rattle/README.md
[proved]: https://github.com/crutcher/verne/blob/bd94fafa1/docs/frontier/rfc02/melt-proved/README.md
[proof]: https://github.com/crutcher/verne/blob/7c16542c3/docs/frontier/rfc02/melt-proof/README.md
[redefine]: https://github.com/crutcher/verne/blob/7c16542c3/docs/frontier/rfc02/redefine/README.md
[C37]: https://github.com/crutcher/verne/blob/7c16542c3/docs/frontier/rfc02/register/claims.md
[C56]: https://github.com/crutcher/verne/blob/cf148c7f5/docs/frontier/rfc02/one-evaluator/gen/Talk.antt
[adr]: ../../../adr/0011-plain-tree-evaluators/README.md
[speed]: ../../design/speed.md
[2847]: https://github.com/crutcher/verne/issues/2847
[rattle]: https://github.com/anthropics/rattle/blob/3237c1496/rattle/docs/REFERENCE.md
[weval]: https://arxiv.org/abs/2411.10559
