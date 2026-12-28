# testkit: what the testing libraries share

`testkit` is the bottom of the testing stack: the test runner (`Env`, `Log`, `Failure`), a `Recorder`
of a test's failures, and `Rng`, a seeded generator of random numbers. It re-exports `Text` and
`report` from [`show`](../show), so tests keep writing `testkit::Text`. [`check`](../check) and [`expect`](../expect) are built on it.

**Use it when** a test's body should run where it can't print, panic or (if it says so) loop: give it
to `Env::check`, and its checks go into a `Log` as data (the runner, #943, ADR 0003/0001). `Recorder`
is the older way, for a test that records failures and prints them itself; `Rng` gives reproducible
random numbers outside `check`'s choice stream.

**Not for** generating test values: `check`'s generators draw from a stream that shrinks, and `Rng`'s
numbers don't. Nor for checking values: `expect`'s matchers say what was expected and found.

## The surface

| Item | What it does |
|---|---|
| `Env::new()`, `with_seed(seed)` | A test's environment: the default seed is 1. |
| `Env::check(self, body) -> Log` | Runs `body(&mut Log, &mut Rng) -> Result<(), Failure>` with a fresh log and a generator seeded from the environment; an `Err`'s failure is the log's last. Total, never panics, does no I/O, and asks of every caller a body that ends and never panics (a `requires` over the closure's `total_if` and `allows`): the closure says `total_if { ⊤ }`. |
| `Env::check_partial(self, body) -> Log` | `check` for a body that never panics but isn't shown to end yet (a loop in test code, which can't take an invariant, or a call to a helper not yet total). Each use is a place for the tightening review to climb. |
| `Env::seed(&self)` | The environment's seed, for a wrapper that runs a body itself. |
| `Log::and(self, other) -> Log` | This log, then `other`'s failures: a test runs its provable checks in a strict body (`check`) and the rest in a partial one (`check_partial`), and finishes both: `Env::new().check(…).and(Env::new().check_partial(…)).finish()`. |
| `Log::note(&mut self, label, &value)` | Context for the failures before it, `label = value` on a line of its own; not a failure, and printed only with failures: `if !(…checks…) { log.note(b"program", &quoted(src)); }` (#1119). |
| `Log::expect(ok, message)` | A check: if `ok` is false, records a failure that says `message`. Prints nothing. |
| `Log::fail(message)`, `failures()`, `text()` | Records a failure; how many; what they say, one to a line. |
| `Log::summary(&self) -> Text` | What `finish` prints: the failures, one to a line, then `N check(s) failed`. |
| `Log::finish(self) -> u8` | The host: prints its `summary` to standard error, in one `report`, and gives the exit status (0 if none, else 1). `#[partial]`, since it prints; its `io` contract says its calls are writes to standard error only, and that it reported something when a check failed. |
| `Failure::new(text)`, `message(bytes)`, `text()` | Why a body stopped, as a value: return it as `Err` to end the body. |
| `Recorder::new()` | A recorder with no failures. |
| `Recorder::fail(&mut self, message)` | Prints `message` and a newline to standard error, in one `report` (its `io` contract names those bytes), and counts a failure. `#[partial]`, since it prints. |
| `Recorder::failures(&self)` | How many failures it has recorded. |
| `Recorder::finish(self) -> u8` | The test's exit status: 0 if nothing failed, 1 if something did. |
| `Rng::new(seed)`, `next()` | splitmix64, tested against the reference's numbers: the same seed gives the same numbers. |
| `Rng::below(n)` | A number from 0 to `n - 1` (0 if `n` is 0), nearly uniform. |
| `Text`, `report` | From `show`: a message built in pieces, and writing bytes to standard error. |

## Semantics

- **A `Recorder` is linear.** It has no `Drop`, so a test must `finish` it, and can't record a
  failure and forget to fail. To read the count and still finish, call `failures()` first.
- **Everything is total and never panics** except `Recorder::fail` and `Log::finish`, which print.
- **The body's environment:** `check` does no I/O, so a body that prints is refused at build, and its
  `requires` refuse, at every call site, a body that may loop or panic: the closure says
  `total_if { ⊤ }` and the crate is `#![never_panics]`. `check_partial` asks only that the body never
  panics. The idiom is a `requires` over the closure's `F-FnOnce.call_once-total_if` and `-allows`
  (Rattle note #959).
- **A `Log` can be dropped,** unlike a `Recorder`: finishing it is the test's job, as its result.

## How it is checked

- **Proofs:** totality and panic freedom; `below`'s bound, and 0 for `n = 0`; `Log::expect` leaves the log as it was when its
  check passes and records a failure when it doesn't; `fail` (both) adds one failure, and `Log::fail` its message and a newline; `and` adds the counts;
  `finish` (both) gives 0 exactly when nothing failed and 1 otherwise; `Env::new`'s seed is 1. What is printed is stated over
  `show`'s `report` contract (#1484): `Recorder::fail` writes its message and a newline to standard error and nothing
  else, and `Log::finish` writes only to standard error, and something whenever a check failed.
- **Tests:** `crates/rattle/testkit/tests`, in a package of its own because it uses `expect`, which is built
  on `testkit`: `Rng` is reproducible and in range, and an empty recorder finishes with 0. The runner's
  tests run on the runner, checking inner runs' logs: a passing body records nothing, each failed check
  is one failure with its message, an `Err` ends the body and comes last, and the seed decides the
  draws, `Rng` is splitmix64 (the reference's numbers for seeds 0 and 7), and `summary` is the failures then the count.
- **Mutants:** `bun tools/typescript/src/mutants.ts testkit --all` kills all 51 (#1484; none is listed in `tests/mutants/testkit.txt`).
- **Plants refused:** `check` dropping the `Err`, `fail` losing its newline (tests fail); `expect`
  inverted (its contract); a body that prints (the build).
- **Proved since:** that a runner records the body's `Err` (`Log::ended`'s contract, which every runner
  ends with).

## Pitfalls

- **Dropping a `Recorder` is a build error** ("a value that can't be dropped is lost here"): `finish`
  it, on every path.
- **`total_if { ⊤ }` on an outer body** asks it of every body run inside: give the inner closure the
  clause too, or the build leaves a `check-…-ends` goal.
