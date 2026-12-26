# Natural operations

The evaluator calls `calc(op, a, b)` on two borrowed `nat::Nat` values.
Build the library and check its contracts from the repository root with

```sh
bazel build //docs/frontier/rfc02/one-evaluator/arithmetic
```

The thirteen operations are in [the model](laws/src/Lib.antt).
Their results are natural numbers of arbitrary size. Comparison returns
0 for less, 1 for equal and 2 for greater. Logarithm ignores the second
operand. Subtraction stops at zero. Division by zero gives zero and
remainder by zero gives the dividend, as in AnTT.

Power refuses exponents over 4096 and returns `None` in that case.
Counting calls to this function gives no bound
on the cost of arithmetic or on the memory that a number can need.
