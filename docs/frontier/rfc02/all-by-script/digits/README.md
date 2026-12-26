# Integer operations on word inputs

Each populated branch of `Bits.two`, `Bits.test` and `Bits.convert` has a wrapper named
after the intrinsic. For example, `digits::add_int(w, a, b)` takes three
`u64` values. It calls the [existing row](../../extract/src/rows.rt) with
arbitrary precision intermediates. Arithmetic returns `Option<u64>` and
comparisons return `Option<bool>`. A successful result agrees with the
selected function on the three inputs. The caller still has to recognize
the operands and supply their width.

The arguments of conversions are output width, input width and value.
Widths above 128 are refused to limit allocation. An arithmetic result
outside a word is also refused. This interface does not report which of
these cases produced `None`.

Set `EVAL_WORK` to a scratch directory and run from this directory.
The first command is only needed to refresh the standalone core.

```sh
nice -n 19 bun ../gen/print.ts
nice -n 19 bun generate.ts
nice -n 19 bazel build --jobs=2 //docs/frontier/rfc02/all-by-script/digits
```
