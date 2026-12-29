# The oracle reads only the selected queries. A separate program then
# maps type names to numbers and writes the observation for each image.
cd "$root"
mapfile -t scripts < <(awk '$3+0>0{print $2}' draw.tsv)
cases=("${scripts[@]}" Sparse Full)
julia1 "$here/extra.jl" "${scripts[@]}"
julia1 "$here/reference.jl" "${cases[@]}" Reduced Listed
julia1 "$here/encode.jl" "${cases[@]}" Reduced Listed
for id in "${cases[@]}" Reduced Listed; do
    printf 'pub mod %sImage\npub mod %sScore\n' "$id" "$id" >> src/Lib.antt
    "$checker" nf -j 1 --process-memory 4GiB "src/${id}Score.antt" results > "$id/nf"
done
julia1 "$here/tabulate.jl" "${cases[@]}"
