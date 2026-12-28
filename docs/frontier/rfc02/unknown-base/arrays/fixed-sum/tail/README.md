# The last zero to fifteen words of the short wrapper

`ShortTail.exact` starts at CMP RCX,RAX. On entry RAX holds the length
n between 16 and 1,024, RCX holds j = 16⌊n/16⌋, RDX points to the data
and XMM0 holds the result of the full rows. The theorem supplies the
exact tree and the function applied to its bits before returning. It
works for any incoming rows trace and either precision on both targets.

The suffix skips an empty tail. Otherwise it loads word j, tests the
low bits of n−1 and adds groups of eight, four, two and one to that
same accumulator. Only then does it add the tail to the rows. In the
eight-add arm OR RCX,9 advances the cursor by nine because the original
j is a multiple of sixteen. `TailFold` checks this arithmetic and all
sixteen residues with a symbolic base. Each data load checks its
displacement against a running count, even if its value is overwritten.
`TailFold.reads` and `bounds` give exactly the consecutive reads from
j up to n exclusive. `TailRepair` checks both branches of the final
NaN test through RET for every possible result word.

From the fixed-sum directory, set `PROJECT` to the assembled scratch
AnTT project including these modules and their library entries. Run

```sh
nice -n 19 bun tail/decode.ts . "$PROJECT/src"
cd "$PROJECT"
nice -n 19 "$ANTT" check -j 1 --step-limit 400000000 --memory-limit 2GiB --process-memory 2500MiB src/ShortTail.antt
```

The decoder takes four installed listings. CMP starts at byte 274 or
248 on baseline, 357 or 515 on native, with binary32 first in each
pair. PCs are relative to CMP. The 14 bytes at relative PC 30 belong
to the header's fallback and have no row in this walk. At relative PC
144 the data walk hands its result to the repair walk. The decoder
emits `TailImage.antt` and `RepairImage.antt`. Trust the installer,
instruction decoder and live-register meanings, the stable array,
private frame, calling convention and checked NaN relocation. The
header, rows and fallback are separate proof obligations.
