# A column per registered proof. The listener owns Roots. It allocates
# one per commit, even when the method world has not moved. Two forks can
# have the same age and length, but cannot have the same new Root object.
module Journal
export Root, Receipt, Entry, commit, accepts, answer, capture, Registry, subscribe!, commit!
export uncontested, guarded

mutable struct Root
    const age::UInt
end

struct Receipt
    root::Root
    column::Int
end

struct Entry
    parent::Root
    root::Root
    valid::BitVector
end

# Julia 1.14.0-rc2. Only ordinary, uniquely selected methods and
# resolved immutable bindings are used by the example. A compiler may
# ask further questions, for example the candidates for a diagnostic.
function answer(age::UInt, types::Type)
    hit = Base._which(types; world=age, raise=false)
    hit === nothing ? nothing : (hit.method, Tuple(hit.sparams))
end

function answer(age::UInt, ref::GlobalRef)
    Base.invoke_in_world(age, isdefined, ref.mod, ref.name) || return nothing
    (Base.lookup_binding_partition(age, ref), Base.invoke_in_world(age, getglobal, ref.mod, ref.name))
end

# A cached _which can itself be stale. Cross-check the current winner
# against competing rows supplied by the listener, including older edits
# that are still live. Equal signatures with the very same representation
# use recency. This is a veto, not a general Julia dispatch implementation.
function uncontested(types::Type, winner::Method, row::Method)
    row === winner && return true
    types <: row.sig || return true
    winner.sig === row.sig && return winner.primary_world > row.primary_world
    Base.morespecific(winner.sig, row.sig) && !Base.morespecific(row.sig, winner.sig)
end

function guarded(age::UInt, q, live)
    result = answer(age, q)
    (result === nothing || q isa GlobalRef) && return result
    all(row -> uncontested(q, first(result), row), live) ? result : nothing
end

function capture(root::Root, queries)
    saved = [q => answer(root.age, q) for q in queries]
    any(isnothing ∘ last, saved) && return nothing
    saved
end

# Save the inverse map too. A single change can invalidate one card and
# restore another, including cards issued at different ages. Count failed
# tests per column so fixing one test cannot hide a second failure.
mutable struct Question
    current::Any
    const subscribers::Vector{Tuple{Int,Any}}
end

mutable struct Registry
    tip::Root
    const questions::Dict{Any,Question}
    const failures::Vector{Int}
    const valid::BitVector
end
Registry(root::Root) = Registry(root, Dict(), Int[], BitVector())

# A receipt can be read immediately, with no intervening note. Verify
# the initial answers at the current tip before allocating any column.
# In particular, a card from another root may contain a new question.
subscribe!(::Registry, ::Nothing) = nothing
function subscribe!(r::Registry, saved)
    checked = Tuple{Any,Any}[]
    for (q, expected) in saved
        item = get(r.questions, q, nothing)
        now = isnothing(item) ? answer(r.tip.age, q) : item.current
        (isnothing(now) || now !== expected) && return nothing
        push!(checked, (q, expected))
    end
    col = length(r.failures) + 1
    for (q, expected) in checked
        item = get!(r.questions, q) do
            Question(expected, Tuple{Int,Any}[])
        end
        push!(item.subscribers, (col, expected))
    end
    push!(r.failures, 0)
    push!(r.valid, true)
    Receipt(r.tip, col)
end

# Single writer. Resolve all queries before changing the registry.
# An old note owns its bits even when the next commit changes them.
function commit!(ask, r::Registry, age::UInt)
    changes = Tuple{Question,Any}[]
    for (q, item) in r.questions
        now = ask(q)
        now === item.current || push!(changes, (item, now))
    end
    visits = 0
    for (item, now) in changes
        for (col, expected) in item.subscribers
            visits += 1
            r.failures[col] += (item.current === expected) - (now === expected)
            r.valid[col] = iszero(r.failures[col])
        end
        item.current = now
    end
    note = Entry(r.tip, Root(age), copy(r.valid))
    r.tip = note.root
    (note, length(changes), visits)
end

# Each element of subscriptions is a set of (question => saved answer)
# pairs. An answer must be stable for ===. A writer can keep a reverse
# index of subscribers. This implementation asks each distinct question
# once per edit and retains only the bits for its readers.
function commit(ask, parent::Root, age::UInt, subscriptions)
    results = Dict{Any,Any}()
    flags = trues(length(subscriptions))
    for (i, questions) in enumerate(subscriptions)
        for (query, expected) in questions
            answer = get!(results, query) do
                ask(query)
            end
            flags[i] &= answer === expected
        end
    end
    (Entry(parent, Root(age), flags), length(results))
end

# Receipts are issued only on a successful slow path. Never reuse column
# numbers while older receipts are live. The writer publishes the root and
# its entries together. Entries and the initial card are trusted local data.
function accepts(c::Receipt, suffix, current::Root)
    root = c.root
    ok = true
    for e in suffix
        root === e.parent && checkbounds(Bool, e.valid, c.column) || return false
        root = e.root
        ok = e.valid[c.column]
    end
    root === current && ok
end
end
