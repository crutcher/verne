# update_unproved: what an update of Base changes for a program

You have a program, and a file of Julia's Base in two versions. `update_unproved` runs the program with each of them in Verne and
says what the update changes for it (#4565): the first call that enters something changed, the first place where anybody could see a
difference, and, where it can be written in Julia, a `@test` line that passes before the update and fails after it.

Every answer has three fields, kept apart:

- **what:** the same, different, or not known. "Not known" names the condition that failed.
- **grounds:** what the answer stands on. Both runs, to their ends; or both runs, up to a turn, if one of them is still going after
  three million turns of Verne's machine.
- **reach:** this run, or every program and every input.

## Running it

```sh
bazel build //crates/verne/cli/update:update_unproved
bazel-bin/crates/verne/cli/update/update_unproved OLD NEW PROGRAM...
```

- **Input:** `OLD` and `NEW` are two versions of a file of Base, or of a part of one, such as one method. One of the two has to be
  what Verne's Base has: that says where the changed methods stand.
- **Output:** the changed methods, then for each program its answer. The exit status is 0 for an answer, also for "not known", and 2 if
  it was called wrongly.

`isequal(x, y) = (x == y)::Bool` becomes `isequal(x, y) = x === y`:

```text
changed    `isequal(x, y)`
tests/conformance/run/base_eq_methods.jl
  what     different
  grounds  both runs, to their ends
  reach    this run
  enters   turn 200, `isequal(M3(1), M3(7))`, the first call of a changed method, `isequal(x, y)`
  seen     turn 229 of the old run, 206 of the new, at line 5 of the output
           old  true
           new  false
  call     turn 200, `isequal(M3(1), M3(7))`, the first call that alone gives something else
           old  true
           new  false
  test     @test isequal(M3(1), M3(7)) === true
```

Of several changed methods it says which one makes the difference: it tries each alone, then pairs (`cause`).

## What it can't say yet

- **Only bodies of methods.** A method that is added or removed, another signature, a constant or a type: "not known", with the name of
  the one that did it. If other changes of the file can be followed, their answer is given too, and marked as being without these.
- **Only programs in one file** that ask nothing of the outside: a program that reads the clock, random numbers, a file or its input
  would have to get the same answers twice, so it is refused, with the name of what it asks.
- **Only programs that Verne can run.** Small ones mostly call none of the changed methods, so a count over such programs says nothing
  about large ones.
- **A moved method may count as changed.** An argument without a name (`f(::Any)`), and a destructured one (`f((a, b))`), is named by
  its place in Base's text. Here the new statement takes the old one's place, so nothing behind it moves.
- **An error that lists methods** shows their lines and the names of their arguments, which the update may change. The answer says so.

## How it is checked

It is unproved: it compares two runs of the machine that `lower` proves, and prints what it saw. What would let it be proved is a
spec of the comparison (`watch.rt`) and of the pairing of statements (`change.rt`), #4565.

`updates` asks it about the 14 updates of #4565 (eight from Julia's history and six made up) and about some that ask for a cause or for "not
known", each against programs of `tests/conformance/run`, and compares the answers, without the numbers of turns
(`updates.sh`, which also writes them anew). Every `@test` line was run with both Bases before it was printed.
