# Both sides use the checker and print the same complete answers.
# Normalize one plan per fixture inside the timed expression, then
# share it across the inputs. Run in both orders with a warm module.
function batches(io, count)
    println(io, """
    data Sheet : Type 0 where
      endSheet : Sheet
      row : Pair ℕ → Sheet → Sheet
    rows : ℕ → (ℕ → Pair ℕ) → Sheet
    rows zero f = endSheet
    rows (suc n) f = row (f n) (rows n f)
    """)
    for mode in ("plain", "staged")
        terms = String[]
        for j in 1:count
            if mode == "plain"
                push!(terms, "rows $batch_size (λ i. direct $fuel i pinned w$j)")
            else
                push!(terms, "let t = plan $fuel pinned w$j in rows $batch_size (λ i. play i t)")
            end
        end
        println(io, "\n$mode : ", join(fill("Sheet", count), " × "))
        println(io, "unfolding rows direct plan play\n$mode = (", join(terms, ", "), ")")
    end
end

const batch_size = 64
function batch(file, count)
    println("Expect the same complete observations and less work with shared plans.")
    println("A disagreement or consistently longer time would count against specialization.")
    flush(stdout)
    normal(file, "plans") # Load the complete module before timing either expression.
    ref = nothing
    for mode in ("plain", "staged", "staged", "plain")
        # Include the same process startup and full printing on each side.
        cmd = `env LC_ALL=C /usr/bin/time -f "CPU %U %S" $antt nf $flags --whole $file $mode`
        t = @elapsed (raw, diag) = invoke_checker(cmd)
        cpu = sum(parse.(Float64, match(r"(?m)^CPU ([\d.]+) ([\d.]+)$", diag).captures))
        @assert length(collect(eachmatch(r"\brow\b", raw))) == count * batch_size
        @assert !occursin(r"\b(other|cut)\b", raw)
        if isnothing(ref)
            ref = raw
        else
            @assert raw == ref
        end
        println("$(count * batch_size) observations, $mode, $(round(t; digits=3)) s elapsed, ",
                "$(round(cpu; digits=2)) s CPU")
    end
end
