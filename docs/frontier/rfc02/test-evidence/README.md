# What a test that passes doesn't say

Three cases from this repository in which "no difference" or "covered" says less than it seems to.

- **No difference isn't the same answer.** [difftest.ts](../../../../tools/typescript/src/difftest.ts) compares Verne with Julia and reports differences. [check.ts](check.ts) gives its function five made-up cases. It reports one of them. Of the four others only one has equal answers: two are refusals by Verne, which it counts and mentions, and in one the answer that Julia gave is marked `open`, which it accepts without a count.
- **A line that ran isn't tested for every input.** [coverage.tsv](coverage.tsv) is an older count of how many cases in the definition's matches 381 programs reach: 5,574 of 35,189, in 33 files. The case for a union in `Choice.loose` was reached 55,596 times, and still gave a wrong answer for a combination that no program had (F75). [cases.jl](cases.jl) has the combination, and Julia's answer.
- **A refusal needn't be a lack of time.** An interpreter of ours at `8971803e5` refuses a number of 8,200 bits however many steps it may make, because half of the width is more than 4,096. For 8,192 bits it's just enough. In Julia both give the same last byte. Only the arithmetic of that limit is repeated here, not the interpreter.

[last-answer](../last-answer) has a fourth: two answers that were equal and both not Julia's.

The saved coverage isn't made anew here: the script only adds it up.

## Run it

Set `JULIA` (1.14.0-rc1) and `JULIA_RC2` (1.14.0-rc2). It takes a few seconds.

```sh
bun docs/frontier/rfc02/test-evidence/check.ts
```
