#!/bin/bash
# Check the library from source, with the local Rattle compiler.
set -euo pipefail
scratch=$(cd "${EVAL_WORK:?set EVAL_WORK to a scratch directory}" && pwd)
if [[ -n ${RATTLE:-} ]]; then RATTLE=$(cd "$RATTLE" && pwd); fi
cd "$(dirname "$0")"
src=$PWD
root=$(cd ../.. && pwd)
main=$(cd "$(git rev-parse --path-format=absolute --git-common-dir)/.." && pwd)
out=$(mktemp -d "$scratch/borrowed.XXXXXXXX")
cd "${RATTLE:-$main/../rattle}/rattle"
export LC_ALL=C TMPDIR=$out

# Use the toolchain's model reader and pinned call table. Its ordinary
# bootstrap writes in the checkout, so load just the table functions.
echo 'Preparing Rattle logic'
source <(sed -n '/^model_header()/,/^# Lists the libraries/p' bootstrap/steps.sh)
write_call_table "$out/call-table/src"

# Read the compiler's library map as data. Extend it with the three
# local projects. Hash the very sources passed to the logic checker.
sed -En '/name = "(compiler_logic|stated_logic|logic)"/,/^\)/ s|.*"//(.*)": "(.*)",|\1 \2|p' bazel/BUILD.bazel |
  sed 's|^antt:std|antt/lib|; s|^antt:native|antt/lib/native|; s|^antt:reals|antt/lib/reals|; s|^antt:text|antt/lib/native-text|; s|^antt:|antt/port/|' > "$out/map"
printf '%s\n' "$root/definition julia" "$root/choosing choosing" "$root/index index" >> "$out/map"
logic=(--logic-hashes "$out/hashes" --threads 2)
while read -r line; do
  folder=${line% *}
  lib=${line##* }
  if [[ $folder == logic/linux/table ]]; then folder=$out/call-table; fi
  dir=$(cd "$folder/src" && pwd -P)
  logic+=(--logic "$lib=$dir")
  mapfile -t files < <(find -L "$dir" -name '*.antt' -printf '%P\n' | sort)
  bash bazel/hash_library.sh "$lib" "$dir" "${files[@]}"
done < "$out/map" > "$out/hashes"
nice -n 19 build/rattle logic --crate-name logic --output "$out/logic" "${logic[@]}"
logic+=(--checked-logic "$out/logic")

# The proof uses the public contracts of core. It does not reprove core.
echo 'Loading core contracts'
core=library/core
specs=()
while read -r file; do
  name=${file#"$core/specs/"}
  if [[ $file == "$core"/proofs/* ]]; then name=../${file#"$core/"}; fi
  specs+=(--antt "$name=$file")
done < <(find "$core/specs" "$core/proofs/Impls.antt" "$core/proofs/Impls" -name '*.antt' | sort)
nice -n 19 build/rattle interface --crate-name core --library-crates core \
  --output "$out/core.rti" --codegen-output "$out/core.rtc" "$core/src/lib.rt"
nice -n 19 build/rattle contracts --crate-name core --library-crates core \
  --output "$out/core.contracts" "${logic[@]}" "${specs[@]}" "$core/src/lib.rt"

echo 'Checking the borrowed library'
flags=()
for file in "$src"/specs/*.antt; do flags+=(--spec "${file##*/}=$file"); done
for file in "$src"/proofs/*.antt; do flags+=(--antt "${file##*/}=$file"); done
nice -n 19 build/rattle theorem --crate-name borrowed --output "$out/borrowed.theorem" \
  "${logic[@]}" --interface "$out/core.rti" --codegen-interface "$out/core.rtc" \
  --contracts "$out/core.contracts" "${flags[@]}" "$src/src/lib.rt"
nice -n 19 build/rattle typing --crate-name borrowed --output "$out/borrowed.typing" \
  "${logic[@]}" --contracts "$out/core.contracts" "$out/borrowed.theorem"
echo 'Borrowed library passed theorem and typing checks'
