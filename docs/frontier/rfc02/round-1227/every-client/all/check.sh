#!/usr/bin/env bash
# Run under nice -n 19. An optional absolute directory reuses an export.
set -euo pipefail
cd "$(dirname "$0")"
: "${EVAL_WORK:?Set EVAL_WORK to an absolute scratch directory}"
export GIT_NO_LAZY_FETCH=1 JULIA_PKG_OFFLINE=true OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
antt=${ANTT:-$HOME/.local/share/rattle-toolchains/3237c149/antt}
julia=${JULIA_RC1:-$HOME/.local/opt/julia-1.14.0-rc1/bin/julia}
rfc=../../../
narrow=false
example=false
if [[ ${1:-} == --example ]]; then
    shift
    example=true
fi
pin=ba38c75b3da751a7d5c3445ef831e76908a009efdb8b43dbfa70890d44858de3
if [[ ${1:-} == --narrow ]]; then
    shift
    narrow=true
    pin=a37156915a925c4cc0f32f523c5f010aba22fad5c3fdabecec1ceab36772fae0
fi

# The old library stays fixed. The extra export roots cover string paths.
probe_source() {
    cat ../calls.jl
    if [[ $narrow == false ]]; then
        sed -E 's/^t00([1-9])\(\)/t01\1()/' "$rfc/fast-paths/digits.jl"
    fi
}
if [[ $# == 0 ]]; then
    images=$(mktemp -d "$EVAL_WORK/library-XXXXXX")
    echo "Image in $images"
    probe_source > "$images/calls.jl"
    timeout -k 1 110s "$julia" -O1 --startup-file=no --threads=1 -C x86-64 \
        "$rfc/definition/tools/export.jl" --batch "$images/calls.jl" "$images"
else
    images=$1
fi
probe_source | cmp "$images/calls.jl" -
# Ignore only checkout paths in the two detours comments for the digest.
digest=$(sed -E 's#(-- the method detours, |^-- detours\(\) @ Main\.Export ).*/(definition/tools/export\.jl:[0-9]+)$#\1\2#' \
    "$images/CallsImage.antt" | sha256sum)
echo "$digest"
[[ $digest == "$pin  -" ]] || { echo "Unexpected library image" >&2; exit 1; }

project=$(bun ../stage.ts --specs)
echo "AnTT project in $project"
dest=$project/src
mkdir "$dest"
cp "$images/CallsImage.antt" "$dest/"
if [[ $narrow == true ]]; then
    printf 'pub mod CallsImage\npub mod Probe\n' > "$dest/Lib.antt"
    cp probe/Probe.antt "$dest/"
    cd "$project"
    timeout -k 1 105s "$antt" nf -j 2 --process-memory 4GiB src/Probe.antt zero_case
    exit
fi

# Keep the earlier unfolding list and declaration bytes. The input at this
# revision contains no quotes or backslashes. Only newlines need escaping.
cp ./*.antt ../src/Setup.antt "$rfc/from-text/src/Open.antt" "$dest/"
sed '/^abbrev pub source/,$d; /^from std.Path/d; s/, ◌++◌$//; s/use Write, Exit, session-Effect/use session-Effect/' \
    ../src/File.antt > "$dest/File.antt"
literal=$(sed -z 's/\n/\\n/g' ../calls.jl)
grep -Fqx "methods = bytes \"$literal\"" "$dest/File.antt"
cp ../given/Translate.antt "$dest/"
patch -s --fuzz=0 "$dest/Translate.antt" < port.patch
cat translation.inc >> "$dest/Translate.antt"
bash digits/install.sh "$dest"
cd "$project"
if [[ $example == true ]]; then
    timeout -k 1 105s "$antt" nf -j 2 --process-memory 4GiB src/Example.antt inspect
    exit
fi
timeout -k 1 115s "$antt" check -j 4 --process-memory 6GiB --no-cache src
