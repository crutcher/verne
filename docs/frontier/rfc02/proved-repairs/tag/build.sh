# Source from run.sh with a fresh export in src/BaseImage.antt.
lib=$DEFINITION/../unknown-inputs/src
for name in BaseCalls BaseCommon BaseDivide BaseNumbers BaseProducts Common Flat Local Reads BaseLocal BaseFlat Paths Return; do
    cp "$lib/$name.antt" src
done
echo 'pub from unknown.BaseImage use image' > src/ProgramsImage.antt
# The old _gcd body has 46 statements. Its loop starts at 14. This
# lowering orders slots 4 through 7 as a,b,k,r and 11 through 12 as
# absd,diff. Map the generated state to these slots. On this build
# the initial shift takes one fewer move to reach, and the paths
# through shift dispatch each take twelve fewer moves.
# Bind the generated path proofs to these IDs and move counts. Each
# equality will be checked against the new image from scratch.
sed -e 's/117/174/g;s/333/312/g;s/228/216/g;s/236/224/g;s/237/225/g;s/289/277/g;s/290/278/g' \
    -e 's/47/46/g;s/312) 15/312) 14/g;s/41/40/g;s/42/41/g' \
    -e 's/r4, some (i k5), some (i b6), some (i a7)/some (i a7), some (i b6), some (i k5), r4/;s/x10, diff11, absd12/x10, absd12, diff11/' \
    "$lib/BaseInner.antt" > src/BaseInner.antt
sed 's/117/174/g' "$lib/BaseLoop.antt" > src/BaseLoop.antt
sed 's/117/174/g;/^from unknown.BaseErrors/d;s/, Reaches//;/^pub left_zero :/,$d' "$lib/BaseOuter.antt" > src/BaseOuter.antt
sed 's/195/185/g' "$lib/BaseLcmPaths.antt" > src/BaseLcmPaths.antt
# Keep the proof of the regular nonzero case, exposing also its proof
# about checked_abs. Revisit all exceptional paths with the real caller.
sed -n '1,23p;/^-- The sign test/,/^at_min :/{ /^at_min :/!p; }' "$lib/BaseGcd.antt" |
    sed '/^from native.Bool/d;/^from julia.State/d;
        /^from unknown.BaseCommon/c\from unknown.BaseCommon use i
        /^from unknown.BaseCalls/c\from unknown.BaseCalls use Returns
        /^from unknown.BaseErrors/c\from unknown.Witness use M
        s/both_top, //;s/gcd_zero, gcd_zero_left, //;s/mag_zero, //;
        s/ap, //;s/, path_sftff, path_sfttf, path_stff, path_sttf//;s/both_min, left_zero, right_zero, //;s/^absolute :/pub absolute :/' > src/Regular.antt
# Reuse the binary lcm theorem with the old function IDs.
sed 's/newL/oldL/g;s/unknown.Signed/unknown.Regular/;s/grind grind result site/grind grind (λ w f. result (within w f)) site/' \
    "$fold/src/Pair.antt" > src/Pair.antt
sed 's/newG, newL, //; /^pub leading_zero/,+1d; s/named 193/named 120/; /^pub new_gcd/,$d' \
    "$fold/src/Witness.antt" > src/Witness.antt
cp "$here"/src/*.antt src
for file in src/*.antt; do
    name=$(basename "$file" .antt)
    [[ $name == Lib ]] || echo "pub mod $name"
done > src/Lib.antt
