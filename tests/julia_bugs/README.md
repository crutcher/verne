# Fifty small Julia bug reports

Copy this directory anywhere. Run the following commands here with Julia 1.10 or newer.
The runner needs only Julia and its standard library. It does not use the network.

```sh
julia run.jl
julia run.jl --show 540
julia run.jl 540 189
julia run.jl --compare OTHER_JULIA
julia run.jl --markdown --jobs 4
julia selftest.jl
```

Start with **#540**. The program constructs a tuple that belongs to one type
but lies outside another. Julia can check both facts and still say the first
type is a subtype of the second. Use `--show` for the complete program, both
answers, the argument, the six observations and links to the sources and report.
You can also run any program directly, for example `julia cases/540.jl`.

## Reading the results

Each program prints **two lines**. The first is a nearby example that stock
1.14.0-rc2 gets right. The second tests the reported problem. A row shows them
in that order, separated by an arrow. Both lines must match exactly. This matters
for #3590, where a difference of one in the numerator vanishes on conversion to
floating point.

- **right** means the process succeeded and both lines matched.
- **wrong** means it succeeded with different output, including missing or extra lines.
- **error** means the process failed. A signal is reported as a crash.
- **timed out** means the process was still running after 15 seconds.
- **not for this platform** means the input does not apply. #3590 uses a 64-bit `Int`.

If a control fails or never prints, investigate it before interpreting the case.
Use `--compare` with a path to another Julia executable. The first column of
observations comes from the Julia running the script. The second comes from the
other executable, even when both identify themselves by the same version.
The runner exits successfully after reporting observations. A command-line or
runner failure exits with status 2. The self-test fails on an unexpected verdict.

## What the counts mean

We picked these cases **because they failed**. Each has a public report, a
safe reproducer and an argument independent of the proposed fix. We looked
first at regressions and included a range of topics. This selection gives no
estimate of failure frequency. **#189** illustrates an open question. Run it
by number to see the provisional answer. It never enters the totals.

The [stored rc2 results](rc2.md) and [history](history.tsv) are from x86-64
Linux. Each history row records right (R), wrong (W) or error (E) for stock
1.10.11, 1.11.9, 1.12.6, 1.13.5, 1.14.0-rc2 and our repaired build in order.
That build is the one of 29 December. A later one of ours, release 6, answers
49 of the 50 rightly: it takes back the repair of #3039 on purpose.
The runner groups the selected reports by area and by the start of the current
stretch of stock failures. The outcome columns come from the live run.

- A **1.14 regression** passed on 1.13.5 and failed on rc2. This includes
  #3583, which failed in 1.10.11, passed on three releases and then failed again.
- **1.10.11 or earlier** means we saw no stock pass. With these observations
  we can bound when a failure began, but cannot identify its first commit.
- **#3590** changed from an exception to a silent wrong answer between 1.13.5
  and rc2. The summary flags this separate transition in the stored history.

## Repeating the checks

The runner starts up to two Julia children at once by default. Use `--jobs N`
to choose one to four workers. Each gets its own temporary directory and runs
with `-O1 --startup-file=no --threads=1`. Children load only the standard
library. The runner puts temporary files and the writable depot in that
directory and removes it on return. The limit covers startup and evaluation.
The cases are trusted local programs. Process isolation does not sandbox code.

The optional source audit requires Git and a Julia checkout containing the
tag `v1.14.0-rc2`. It reads the tag without switching branches.

```sh
julia check_quotes.jl JULIA_SOURCE
julia check_quotes.jl JULIA_SOURCE RC2_STDLIB
```

LinearAlgebra and Statistics have separate repositories. The audit checks
their repository URLs and revisions in the tag, then reads excerpts from
their installed sources. Run it with stock rc2 or supply its standard library
directory as the second argument. Each quotation must begin on the cited
line. The check folds whitespace and compares the remaining characters
literally. The inference from each quotation is for the reader.
