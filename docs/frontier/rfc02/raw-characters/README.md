# `ispunct` and `isletter` on malformed characters

**Verne's rule for `ispunct` and `isletter` differs from Julia on some malformed characters that Verne can't make today.**

A `Char` is a word of 32 bits, and not every word is a character. `0x21000000` is `!`. `0x21000001` is malformed, and Julia 1.14.0-rc1 says that it's no punctuation. Verne's rule reads only the first byte if the word is below 2^31, so it takes both for `!`. With `0x41000000`, which is `A`, it's the same for `isletter`.

Of 1,152 words that were tried (128 first bytes, nine endings each), 138 differ for `ispunct` and 312 for `isletter`.

**No Verne program is known that shows it.** Verne refuses to turn a number into a character this way. It begins to matter if that is allowed one day, or if compiled code gets a character from elsewhere. [base-theorems](../base-theorems) (C75) has theorems for every character, malformed ones too, but for `isdigit`, `iscntrl` and `isxdigit` only. They don't carry over to these two.

**How it was compared:** the script reads the rule in `crates/verne/eval/specs/Chars.antt` and `Classes.antt`, and stops if the lines have changed. It then computes the rule itself with the repository's table of characters. Verne wasn't run.

Set `JULIA` (1.14.0-rc1), and run

```sh
bun docs/frontier/rfc02/raw-characters/check.ts
```
