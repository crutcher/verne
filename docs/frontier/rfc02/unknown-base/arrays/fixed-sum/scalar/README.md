# Entry and scalar code

`Front.exact` follows each fixed entry wrapper. It returns +0 or copies
the first word for lengths zero and one. Otherwise it calls the pinned
node with bounds 0 and n, then normalizes only a NaN. The binary64
instruction rows reduce to the earlier `EntryImage`. The binary32 rows
have different jumps and a shorter NaN test. `FrontIntel` models the
live registers for this case, including the low 32 bits copied by MOVD.

`Scalar.run` follows each chain kernel for any nonempty interval with
a signed 64-bit endpoint. `Scalar.exact` specializes it to at most 15
words. `Chain32` converts the four-byte address scale and displacements
to element indices. After that conversion AnTT checks that each row is
equal to the corresponding `ScalarImage` row. This reuses the loop
proof including the partial first trip and the index bounds on loads.

Run from the fixed-sum directory. Set `PROJECT` to the assembled
scratch AnTT project, including these modules in its library list.

```sh
nice -n 19 bun scalar/decode.ts . "$PROJECT/src"
cd "$PROJECT"
for module in Front Scalar
do
    nice -n 19 "$ANTT" check -j 1 --step-limit 400000000 --memory-limit 2GiB --process-memory 2500MiB "src/$module.antt"
done
```

The decoder writes `FrontImage.antt` and `ChainImage.antt`. It takes
instruction boundaries and the two checked relocations from the
installer. The bytes name AnTT operations. AnTT computes the actual
branches. The proof depends on the decoder, instruction meanings,
calling convention, live bytes, stable array and a valid stack and poll.
It does not verify the hardware or the runtime.
