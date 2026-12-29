# Running a file’s methods from source

If the tree finishes a supported file, every finished run of the lowered
file gives the same value or throw and the same final process. There is
a fuel bound above which every run finishes, and the versions with a
binding also agree on its final state.

## A file that returns 5

```julia
struct S end
Base.firstindex(::S) = 1
Base.lastindex(::S) = 2
Base.getindex(::S, i) = i
s = S()
f(x) = x + 1
advance() = (global x = f(x))
begin
    x = 0
    if 0 < s[begin] < f(s[end])
        while x < 3
            advance()
        end
    end
    f(f(x))
end
```

With Base loaded, the two indices are 1 and 2. The test succeeds,
three calls to `advance` leave `x` at 3, and the last two calls add 2.
[WideCases.antt](examples/WideCases.antt) applies the theorem and
computes the answer in AnTT. Start there, then read
[Whole.antt](files/Whole.antt) for the statement and
[Programs.antt](methods/Programs.antt) for recursion.

## Where the two runs meet

Both sides share resolution, dispatch at the frame’s world, frame setup
and the stored lowered bodies. The tree uses the selected body number to
find the resolved source of each explicit method in the file. It runs
that source even on callbacks from preloaded code. Preloaded methods
and generated constructors run as lowered code. The tree installs plain
untyped definitions itself. With positive installation fuel it can also
share the runtime installer for initial structs and typed or prefixed
definitions, as above.

Reached statements must resolve in Main and pass syntax and size checks.
These cover literals, reads, nested positional calls, operators, indexing
with `begin` and `end`, comparison chains, local and global assignments,
blocks, `if` and `while`. Both branches must fit. Even a dead `break`
falls outside the plain fragment. The proof assumes tree completion at
fixed call depth. It makes no termination claim.

`Whole.file` targets `Run.run_program_from` on an AST. `Whole.bound`
targets `RunWith.steps_w` with foreign calls and collected writes.
Fallible writes use `Whole.program` and the extended driver `Script.execute`.

## Exact loop fuel

Start at `Process.start` with global `n` set to any nonnegative Int64.

```julia
f(x) = x + 1
x = 0
while x < n
    global x = f(x)
end
x
```

The tree needs **n + 1** tests. The minimum uniform fuel
allowance per lowered statement is **13n + 8**. Each trip costs 13
and the final test and exit cost 8. Statements start with fresh fuel,
so the file takes the maximum of their costs ([Trip](examples/Trip.antt),
[Laps](examples/Laps.antt)).

## Check from the repository root

```sh
nice -n 19 bash docs/frontier/rfc02/source-methods/run.sh --no-cache
```

Allow one to four minutes on one core. Use Bash, Git, tar, Bun, GNU sed, GNU coreutils, Rattle
and AnTT at `3237c149`. Set `RATTLE` to the Rattle checkout with generated logic if it is
not a sibling and `ANTT` to the checker if needed. Git must have
`efe436913` locally. The script archives its crates into fresh scratch,
adds three later evaluator proofs from `walk/lemmas` and supplies
stand-ins for generated types. This checks the specs independently of
the binary build.

Add `--programs` to check 14 files with Julia 1.14.0-rc1 and both
Verne engines. Set `JULIA` and `VERNE` to the executables. Use a Verne
build for the pinned crates. See [PORT.md](PORT.md) for the port order.
