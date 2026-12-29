# Reproduce the original stop with the script wrapper. Append the
# checks to the generated file to access the names local to the image.
(
    set -e
    mkdir "$root/Alias"
    cd "$root/Alias"
    echo 'println(Base.StridedArray.body.var isa TypeVar)' > script.in
    julia1 "$yard/lower.jl" script.in script.jls
    sed -e 's|@DOCS@|false|g' -e 's|@PATH@|"script.jls"|g' "$yard/wrapped.jl" > wrapped.jl
    julia1 "$def/tools/script.jl" --batch wrapped.jl "$PWD" > wrapped.log
    {
        grep '^from ' "$here/Borrow.antt"
        cat WrappedImage.antt
        grep -v '^from ' "$here/Borrow.antt"
    } > "$root/src/WrappedImage.antt"
    printf 'pub mod WrappedImage\n' >> "$root/src/Lib.antt"
)
