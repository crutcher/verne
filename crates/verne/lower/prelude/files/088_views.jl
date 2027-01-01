# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/views.jl:17-18
replace_ref_begin_end!(__module__::Module, @nospecialize ex) =
    replace_ref_begin_end_!(__module__, macroexpand!(__module__, ex), nothing, 0)[1]

#@ base/views.jl:20-158
function replace_ref_begin_end_!(__module__::Module, ex, withex, escs::Int)
    @nospecialize
    used_withex = false
    function escapes(@nospecialize(ex), escs::Int)
        for _ = 1:escs
            ex = esc(ex)
        end
        return ex
    end
    # retrieve `ex` at depth `escs`
    function unwrap_scopes(@nospecialize(ex), escs::Int)
        while isexpr(ex, :var"hygienic-scope") || (escs > 0 && isexpr(ex, :escape))
            escs += isexpr(ex, :escape) ? -1 : 1
            ex = (ex::Expr).args[1]
        end
        return ex
    end
    function handle_refexpr!(__module__::Module, ref_ex::Expr, main_ex::Expr, withex, escs::Int)
        local used_withex
        ref_ex.args[1], used_withex = replace_ref_begin_end_!(__module__, ref_ex.args[1], withex, escs)
        S = gensym(:S) # temp var to cache ex.args[1] if needed. if S is a global or expression, then it has side effects to use
        assignments = []
        used_S = false # whether we actually need S
        # new :ref, so redefine withex
        nargs = length(ref_ex.args) - 1
        need_temps = false # whether any arg needs temporaries

        # First pass: determine if any argument will needs temporaries
        for j = 2:nargs+1
            exj = unwrap_scopes(ref_ex.args[j], escs)
            if isexpr(exj, :...)
                ref_ex.args[j] = Expr(:..., Meta.reescape(exj.args[1], ref_ex.args[j]))
                need_temps = true
            end
        end
        if nargs == 0
            return main_ex, used_withex
        elseif nargs == 1
            # replace with lastindex(S)
            ref_ex.args[2], used_S = replace_ref_begin_end_!(__module__, ref_ex.args[2], (:($firstindex($S)),:($lastindex($S))), escs)
        else
            ni = 1
            nx = 0
            J = nargs + 1

            # Second pass: if any need temps, create temps for all args
            temp_vars = Tuple{Int,Symbol}[]
            for j = 2:J
                n = nx === 0 ? ni : :($nx + $ni)
                exj, used_arg = replace_ref_begin_end_!(__module__, ref_ex.args[j], (:($firstindex($S,$n)),:($lastindex($S,$n))), escs)
                used_S |= used_arg
                ref_ex.args[j] = exj
                ni += 1
                if need_temps
                    isva = isexpr(exj, :...) # implied need_temps
                    if isva
                        exj = exj.args[1]
                    end
                    if isa_ast_node(exj) # create temp to preserve evaluation order and count in case `used` gets set later
                        exj = gensym(:arg)
                        push!(temp_vars, (j, exj))
                    end
                    if isva
                        ni -= 1
                        nx = nx === 0 ? :(length($exj)) : :($nx + length($exj))
                    end
                end
            end

            # Third pass: if `used`, need to actually make those temp assignments now
            if used_S
                for (j, temp_var) in temp_vars
                    exj = ref_ex.args[j]
                    isva = isexpr(exj, :...) # implied need_temps
                    if isva
                        exj = exj.args[1]
                    end
                    # like S, at depth 0, since `withex` may refer to it
                    temp_var = escapes(temp_var, escs)
                    push!(assignments, :(local $temp_var = $exj))
                    ref_ex.args[j] = isva ? Expr(:..., temp_var) : temp_var
                end
            end
        end

        if used_S
            S0 = ref_ex.args[1]
            S = escapes(S, escs)
            ref_ex.args[1] = S
            main_ex = :(local $S = $S0; $(assignments...); $main_ex)
        end
        return main_ex, used_withex
    end
    if isa(ex,Symbol)
        if ex === :begin
            withex === nothing && error("Invalid use of begin outside []")
            return escapes((withex::NTuple{2,Expr})[1], escs), true
        elseif ex === :end
            withex === nothing && error("Invalid use of end outside []")
            return escapes((withex::NTuple{2,Expr})[2], escs), true
        end
    elseif isa(ex,Expr)
        if ex.head === :ref # n.b. macroexpand.scm design is incapable of tracking :begin and :end scope, so emulate that here too and ignore escs
            return handle_refexpr!(__module__, ex, ex, withex, escs)
        elseif ex.head === :var"hygienic-scope"
            # no longer our expression
            escs += 1
        elseif ex.head === :escape
            # our expression again once zero
            escs == 0 && return ex, used_withex
            escs -= 1
        elseif ex.head === :meta || ex.head === :inert || ex.head === :quote
            # not executable (`macroexpand!` leaves a `quote` only inside `module` or `toplevel`)
            return ex, used_withex
        elseif last(string(ex.head)) == '=' &&
               Meta.isexpr(unwrap_scopes(ex.args[1], escs), :ref)
            lhs = ex.args[1]
            ref_ex = ex.args[1] = unwrap_scopes(lhs, escs)::Expr
            ref_ex.args = Any[Meta.reescape(a, lhs) for a in ref_ex.args]
            for i = eachindex(ex.args)
                if i == 1
                    # we'll deal with the ref expression later
                    continue
                end
                ex.args[i], used = replace_ref_begin_end_!(__module__, ex.args[i], withex, escs)
                used_withex |= used
            end
            ex, used = handle_refexpr!(__module__, ref_ex, ex, withex, escs)
            used_withex |= used
            return ex, used_withex
        end
        # recursive search
        for i = eachindex(ex.args)
            ex.args[i], used = replace_ref_begin_end_!(__module__, ex.args[i], withex, escs)
            used_withex |= used
        end
    end
    return ex, used_withex
end

#@ base/views.jl:233-233
@propagate_inbounds maybeview(A, args...) = getindex(A, args...)

#@ base/views.jl:234-234
@propagate_inbounds maybeview(A::AbstractArray, args...) = view(A, args...)

#@ base/views.jl:235-235
@propagate_inbounds maybeview(A::AbstractArray, args::Union{Number,AbstractCartesianIndex}...) = getindex(A, args...)

#@ base/views.jl:236-236
@propagate_inbounds maybeview(A) = getindex(A)

#@ base/views.jl:237-237
@propagate_inbounds maybeview(A::AbstractArray) = getindex(A)

#@ base/views.jl:245-245
_views(x) = x

#@ base/views.jl:246-292
function _views(ex::Expr)
    if ex.head in (:(=), :(.=))
        # don't use view for ref on the lhs of an assignment,
        # but still use views for the args of the ref:
        arg1 = ex.args[1]
        Expr(ex.head, Meta.isexpr(arg1, :ref) ?
                        Expr(:ref, mapany(_views, (arg1::Expr).args)...) : _views(arg1),
                _views(ex.args[2]))
    elseif ex.head === :ref
        Expr(:call, maybeview, mapany(_views, ex.args)...)::Expr
    else
        h = string(ex.head)
        # don't use view on the lhs of an op-assignment a[i...] += ...
        if last(h) == '=' && Meta.isexpr(ex.args[1], :ref)
            lhs = ex.args[1]::Expr

            # temp vars to avoid recomputing a and i,
            # which will be assigned in a let block:
            i = Symbol[Symbol(:i, k) for k = 1:length(lhs.args)-1]

            # for splatted indices like a[i, j...], we need to
            # splat the corresponding temp var.
            I = similar(i, Any)
            for k = 1:length(i)
                argk1 = lhs.args[k+1]
                if Meta.isexpr(argk1, :...)
                    I[k] = Expr(:..., i[k])
                    lhs.args[k+1] = (argk1::Expr).args[1] # unsplat
                else
                    I[k] = i[k]
                end
            end

            Expr(:var"hygienic-scope", # assign a and i to the macro's scope
                 Expr(:let,
                      Expr(:block,
                           :(a = $(esc(_views(lhs.args[1])))),
                           Any[:($(i[k]) = $(esc(_views(lhs.args[k+1])))) for k=1:length(i)]...),
                      Expr(first(h) == '.' ? :(.=) : :(=), :(a[$(I...)]),
                           Expr(:call, esc(Symbol(h[1:end-1])),
                                :($maybeview(a, $(I...))),
                                mapany(e -> esc(_views(e)), ex.args[2:end])...))), Base)
        else
            exprarray(ex.head, mapany(_views, ex.args))
        end
    end
end
