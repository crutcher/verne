# Run a table of terms

From the repository root, build the driver and run three requests.

```sh
D=docs/frontier/rfc02/one-evaluator/demo
bazel build //$D
printf '2  1  10 0\n3  0 8  0 3  1 0 1\n3  3 0 2  3 1 2  2 0 2\n' | bazel-bin/$D/demo
```

This prints `(8 3)`, then `11`, then `none`, on separate lines. The first
request returns the pair. The second adds its fields. The third has too
little fuel to return the pair.

## Input

Standard input holds unsigned decimal numbers separated by ASCII
whitespace. Only literal and value payloads can exceed 64 bits.
Each of three tables starts with its row count. Rows are
numbered from zero. A reference within a table must name an earlier row.
Two references to one row share a node in memory.

1. Each instruction starts with a tag. Its arguments are instruction
   references except for literals, depths and operation numbers.

   | Row | Instruction |
   |---|---|
   | `0 n` | Literal natural |
   | `1` | Identity |
   | `2`, `3` | Left or right projection |
   | `4 i j` | Sequence |
   | `5 i j` | Fork |
   | `6 i` | Lambda |
   | `7` | Call |
   | `8 i j` | Split |
   | `9 i` | Fix |
   | `10 n` | Primitive number `n` |
   | `11 n i` | Try native number `n`, falling back to instruction `i` |
   | `12 n` | Read the variable under `n` later binders |
   | `13 i j` | Evaluate a function and its argument, then invoke the function |
   | `14 i` | Run a closed term with a zero environment |
   | `15 i` | Run `i`, allowing exact replay of the call and its fuel cost |

   Primitive numbers 0 through 12 select Add, Sub, Mul, Div, Mod, Pow,
   Max, Min, Xor, And, Or, Log and Cmp in that order.
   Native numbers 0 through 23 select list indexing, map lookup, the first
   type of a signature, text equality, a list prefix, name lookup,
   a history without removals, type equality, value equality, list append,
   type membership, matching names, non-union members, the method filter
   followed by the list of methods still to match, list length and the
   present values of a parameter list, used modules, exported names,
   reference ordering, map insertion, a test for types without variables,
   union construction and binding a completed `give`.
2. Each value is `0 n` for a natural, `1 i j` for a pair of values or
   `2 c i` for a closure with instruction `c` and saved value `i`.
3. Each request is `fuel c i`. It runs instruction `c` on value `i`.

## Output and limits

Each answer is a decimal natural, a pair `(left right)` or `clos` for
a closure. The evaluator answers `none` for a refused computation or
exhausted fuel. A malformed batch or a read error gives exit status 2.
A write error gives status 1.

The [evaluator's theorem](../README.md) starts after loading. The driver
has no contract relating input or output bytes to terms. It buffers the
whole input and output. Printing uses an explicit stack and expands
shared pairs at every occurrence. The output can greatly exceed the
input size. Deep values can still exhaust the native stack on drop.
