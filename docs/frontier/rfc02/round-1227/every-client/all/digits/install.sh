#!/usr/bin/env bash
# Specialize the existing decimal proofs to the calling context of println.
set -euo pipefail
cd "$(dirname "$0")"
dest=$1
src=../../../../fast-paths/src
cp Spell.antt "$src/Cases.antt" "$dest/"
for m in Spell Cases Moves Sizes Width Table Pairs Writer String; do
    echo "pub mod $m"
done >> "$dest/Lib.antt"
# Enter string after 138 moves instead of its single dispatch move.
# The other end is the return to show, so only the two entry counts change.
sed 's/^to_sign = 206$/to_sign = 343/;s/^end_zero = 1260$/end_zero = 1397/' "$src/Moves.antt" > "$dest/Moves.antt"
# Rebind the immutable two-digit table and getindex in CallsImage.
sed 's/(start 331)/(start 377)/;s/named 145 empty/named 138 empty/;s/from fast.Common use i/from julia.Rows use int as i/;s/from fast.Strings use initial/from own.Definition use initial/;s/(initial 0)/initial/g;s/from fast\./from own./' "$src/Table.antt" > "$dest/Table.antt"
sed 's/from fast\./from own./' "$src/Pairs.antt" > "$dest/Pairs.antt"
for m in Sizes Width Writer String; do
    sed -e '/^pub string :/,$d' \
        -e 's/from julia.Driven use Host, drive/from julia.Driven use drive/' \
        -e 's/from julia.Driven use Host$/from own.Spell use Caller/' \
        -e 's/from fast.Common use i, cut/from julia.Rows use int as i\nfrom own.Spell use cut, Caller/' \
        -e 's/from fast.Guard/from own.Spell/;s/from fast.Strings/from own.Spell/;s/, StringAgrees$//' \
        -e 's/Shows env /Shows env x /g;s/prefix env /prefix env x /g' \
        -e 's/drive ours env/drive ours accept/g;s/initial x/initial env x/g;s/read env/read accept/g' \
        -e 's/from fast\./from own./;s/\bHost\b/Caller/g' \
        -e '/^from text.TextBytes use bytes$/d;/^from Rattle.base.specs use int$/d;/^from Rattle.eval.specs.Builtins/d;s/use refl, sym, subst/use refl, subst/;s/, append-nil$//' \
        "$src/$m.antt" > "$dest/$m.antt"
    if [[ $m == String ]]; then sed -i '1c -- From an arbitrary word to the full state on return from string.' "$dest/$m.antt"; sed -i '/^from std.List/d' "$dest/$m.antt"; fi
    if [[ $m != String ]]; then sed -i '1i from own.Definition use accept' "$dest/$m.antt"; fi
done
# At width 19 with a sign, the writer needs 185 + 315 + 9 * 605 + 441.
# Check every concrete row against that maximum before indexing the table.
sed -E -i '
    s/^from own.Spell use prefix, Shows$/&, Bounded, fit/
    s/^pub ((positive|negative)[0-9]+) :/abbrev pub \1 :/
    /^mod _/,$ {
        s/Shows env x/Bounded 6386 env x/g
        s/\((positive([0-9]+) env x m k hm),/(fit env x (counted env x m false k \2) (output false \2 m) (\1) refl,/
        s/\((negative([0-9]+) env x m k hm),/(fit env x (counted env x m true k \2) (output true \2 m) (\1) refl,/
    }
' "$dest/Writer.antt"
# Carry the bound back through lookup, estimation, sign and entry.
sed -i '
    s/initial, Shows, prefix/initial, Bounded, extend/
    s/Shows env x (counted/Bounded 6386 env x (counted/g
    s/Shows env x (sign/Bounded 7520 env x (sign/g
    s/Shows env x (initial/Bounded 7864 env x (initial/g
    s/prefix env x (lookup/extend 6386 env x (lookup/
    s/prefix env x (onward/extend 6508 env x (onward/
    s/prefix env x (sign/extend 6902 env x (sign/
    s/prefix env x (initial/extend 7520 env x (initial/
    s/= (end_zero, refl)/= ((end_zero, refl), omega)/
' "$dest/String.antt"
echo 'pub mod Stream' >> "$dest/Lib.antt"
cp Stream.antt "$dest/"
bash lengths.sh >> "$dest/Stream.antt"
cat finish.inc >> "$dest/Stream.antt"
