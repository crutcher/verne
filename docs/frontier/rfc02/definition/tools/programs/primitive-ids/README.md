# Primitive identities and identity table order

From RFC 02 with Julia 1.14.0-rc1 on a 64-bit machine, run

```sh
NATIVE_IDS=1 bun evaluator/count.ts programs definition/tools/programs/primitive-ids --cores 1
```

I01 compares the printed identity numbers of values of all 13 types
covered by the image. Negative numbers, high bits and negative zero
test the conversion from bytes. In particular, rc1 sign extends the
one-byte input. Its two-byte load returns an unsigned number.

I02 checks an identity table with three keys that compare equal as
numbers. Its values print in table order. All three lookups should
give true. The order can depend on the Julia build. Use the same
build for export and comparison.
