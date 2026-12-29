# Sourced by run.sh. Work in a separate directory for each image.
export_image() (
    set -e
    id=$1
    mkdir -p "$root/$id" || exit 1
    cd "$root/$id" || exit 1
    mode=grid
    if [[ $id == [CD][0-9]* ]]; then
        mode=script
        docs=false
        flags=()
        if [[ $id == D* ]]; then
            docs=true
            flags=(--docs)
        fi
        julia1 "$yard/lower.jl" "${flags[@]}" "$archive/corrected/in/$id.in" script.jls || exit 1
        sed -e "s|@DOCS@|$docs|g" -e 's|@PATH@|"script.jls"|g' "$yard/wrapped.jl" > "$id.jl" || exit 1
    fi
    julia1 "$here/collect.jl" "$def/tools/export.jl" "$mode" "$id.jl"
)
