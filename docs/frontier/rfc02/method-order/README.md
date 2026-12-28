# The same two methods, three answers

In Julia 1.14.0-rc1 the choice between two methods can depend on which was defined first, and on a third that is gone:

| How it came about | `f(Any)` |
|---|---|
| the method that gives 1, then the one that gives 2 | 2 |
| the other way round | 1 |
| as in the first row, then a third is defined and deleted | an error: ambiguous |

[cases.jl](cases.jl) has the signatures. The last function is called for the first time after the third method is gone, so this isn't an old answer that was remembered.

It shows that two conditions of [choosing](../choosing) (C32) are needed for Julia, too: a remembered choice holds if the methods are the same **and in the same order**, and new definitions are cheap to check **unless a method was removed.** Why rc1 does this wasn't looked into, and our definition wasn't asked.

Set `JULIA` (1.14.0-rc1), and run

```sh
bun docs/frontier/rfc02/method-order/check.ts
```
