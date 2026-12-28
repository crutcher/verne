# Which calls does one installed node make?

`Router.exact` covers binary32 and binary64 on both targets, for every
nonempty half-open interval whose end fits in a signed 64-bit register.
It checks the following plan.

* Below 16 words, call `chain(b,e)`.
* Through 1,024 words, call `rows(b,q)` with the number of full rows.
  If a tail remains, add the rows result to `chain(b+16q,e)`.
* Above 1,024 words, call the left and right halves. An odd word goes to
  the left. Add the right result to the saved left result.

The last two additions have different operand orders. `RouteIntel.join`
records them as `extra` and `split`. The plan leaves the called functions
and numerical additions for the enclosing proof.

From the fixed-sum directory, set `PROJECT` to an assembled scratch
project containing these modules and their library entries. Then run

```sh
nice -n 19 bun node/decode.ts . "$PROJECT/src"
cd "$PROJECT"
nice -n 19 "$ANTT" check -j 1 --step-limit 400000000 --memory-limit 2GiB --process-memory 2500MiB src/Router.antt
```

The decoder writes `RouteImage.antt` from four 224-byte listings. It
checks boundaries, relative jumps and the width of the spill operations.
AnTT follows the actual rows and computes the branches again. The walk
has five blocks of fuel, including return. `Router.normalize` reduces
the four walks on symbolic indices. `Router.certify` checks the arithmetic,
including signed comparison, 64-bit wraparound and the 32-bit AND with
2032. The mask clears the four low bits of the length on the arm where
the length is at most 1,024.

Assume faithful live capture and decoding, checked relocations, the
listed instruction meanings, a valid private frame and poll, stable
code and array, normal returns and the calling convention. The model
keeps one spill at RBP−40 or RBP−36 depending on precision. Only
callee-saved registers and that slot survive each symbolic call.
