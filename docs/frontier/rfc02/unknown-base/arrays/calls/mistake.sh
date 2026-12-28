# mistake NAME FILE OLD NEW MODULE LEMMA: with NEW for OLD in FILE, AnTT has to refuse LEMMA of MODULE.
mistake() {
  local file=src/$2.antt log=$dir/mistake.log
  cp "$file" "$dir/kept"
  [[ $(grep -cF -- "$3" "$file") == 1 ]] || { echo "$1: the place to change isn't there once" >&2; exit 1; }
  OLD=$3 NEW=$4 bun -e 'const f = process.argv[1]; const s = await Bun.file(f).text(); await Bun.write(f, s.replace(process.env.OLD, () => process.env.NEW))' "$file"
  if check "src/$5.antt" > "$log" 2>&1; then echo "$1: AnTT accepted it" >&2; exit 1; fi
  local lemma
  lemma=$(grep -vE ' (warning|note): ' "$log" | grep -oE "^src/$5.antt:.*in .$6.[:)]" | head -1 | grep -oE "$6.[:)]$" | tr -d '`:)') ||
    { echo "$1: refused for another reason" >&2; tail -3 "$log"; exit 1; }
  echo "refused in $5.$lemma: $1"
  mv "$dir/kept" "$file"
}
