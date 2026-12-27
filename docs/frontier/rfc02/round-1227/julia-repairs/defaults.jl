# A default may bind names in several ways. Keep the call sites and the
# intermediate method the same while renaming only the bound variable.
module Defaults
function compare()
    changed = 0
    total = 0
    for pair in (
        (:(let U=1; U end), :(let T=1; T end)),
        (:((U->U)(1)), :((T->T)(1))),
        (:(only([U for U in 1:1])), :(only([T for T in 1:1]))),
        (:(only(U for U in 1:1)), :(only(T for T in 1:1))),
        (:(let (U,_)=(1,0); U end), :(let (T,_)=(1,0); T end)))
        results = map(pair) do expr
            f = gensym(:optional)
            func = @eval begin
                $f(x::T=1, y=$expr) where T = y
                $f(::Int) = 2
                $f
            end
            @assert Base.invokelatest(func, 1.0) == 1
            Base.invokelatest(func)
        end
        total += 1
        changed += results[1] != results[2]
        println("Default pair ", total, " => ", results)
        "--check" in ARGS && @assert results == (2,2)
    end
    println("Renamings changing dispatch: ", changed, "/", total)
end

bound(x::S=[1], y=T) where {T,S<:AbstractVector{T}} = y
keyword(x=(let T=1; T end); k::T) where T = (x,k,T)
keyword_bound(; k::S, y::T) where {T,S<:AbstractVector{T}} = (y,T)
const outer = 7
left(; a=outer, b=(local outer; 2), c=(v->v)) = (a,b)
right(; a=outer, b=(local outer; 2), c=(a->a)) = (a,b)
function extra()
    @assert bound() === Int
    @assert keyword(k=0.5) === (1,0.5,Float64)
    @assert keyword_bound(k=[1], y=1) === (1,Int)
    @assert left() == right() == left(c=3) == right(c=3) == (7,2)
    println("Bounds and keyword scopes passed")
end
end
Defaults.compare()
"--check" in ARGS && Defaults.extra()
