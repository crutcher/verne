# Julia 1.14.0-rc2. Keep all test methods private to this run.
# These tiny bodies return constants or one global. For those bodies
# we know the complete list of questions by inspection.
include("Journal.jl")
using .Journal

module Example
module A
export K
const K = 8
end
module B
const K = 9
end
using .A
readK() = K
left = 4
right = 5
pair() = (left, right)
f(x) = 1
function install()
    Core.eval(@__MODULE__, :(f(x::Int) = 2))
    (Base.tls_world_age(), f(1))
end
end

function demo()
    age = Base.get_world_counter()
    start = Root(age)
    f, readK = Example.f, Example.readK
    slow = Base.invoke_in_world(age, f, 1)
    second = Base.invoke_in_world(age, readK)
    cards = [capture(start, (Base.typesof(f,1),)),
             capture(start, (Base.typesof(readK), GlobalRef(Example, :K)))]
    @assert !any(isnothing, cards) && (slow, second) == (1, 8)
    registry = Registry(start)
    a, b = [subscribe!(registry, c) for c in cards]
    log = Entry[]
    push(age) = begin
        parent = isempty(log) ? start : last(log).root
        expected, n = commit(q -> answer(age, q), parent, age, cards)
        note, _, _ = commit!(q -> answer(age, q), registry, age)
        @assert n == 3 && expected.valid == note.valid
        push!(log, note)
        note.root
    end
    # Warm hits actually skip the call. Replay is a separate test oracle.
    function use(root, expected, old, fn, args...)
        r = fn === f ? a : b
        hit = accepts(r, log, root)
        @assert hit == expected
        value = hit ? old : Base.invoke_in_world(root.age, fn, args...)
        @assert value === Base.invoke_in_world(root.age, fn, args...)
        value
    end
    old, x = Base.invoke_in_world(age, Example.install)
    @assert old == age && x == 1
    @assert use(push(old), true, slow, f, 1) == 1
    current = push(Base.get_world_counter())
    @assert use(current, false, slow, f, 1) == 2
    @assert use(current, true, second, readK) == 8
    @assert isnothing(subscribe!(registry, cards[1]))
    @assert length(registry.failures) == 2
    empty = Registry(current)
    @assert isnothing(subscribe!(empty, Iterators.flatten(reverse(cards))))
    @assert isempty(empty.questions) && isempty(empty.valid)
    fresh = subscribe!(empty, capture(current, (Base.typesof(f,1),)))
    @assert accepts(fresh, Entry[], current)
    @assert !accepts(a, log[1:1], current)
    @assert !accepts(a, log[2:2], current)
    @assert !accepts(b, reverse(log), current)
    @assert !accepts(b, log, Root(current.age))
    @assert !accepts(Receipt(start, 3), log, current)
    Core.eval(Example, :(unrelated(x) = 42))
    next = push(Base.get_world_counter())
    @assert use(next, false, slow, f, 1) == 2
    @assert use(next, true, second, readK) == 8
    # Delete the intervening method. The original winner is visible again.
    Base.delete_method(answer(next.age, Base.typesof(f,1))[1])
    restored = push(Base.get_world_counter())
    @assert use(restored, true, slow, f, 1) == 1
    Core.eval(Example, :(import .B: K))
    shadow = push(Base.get_world_counter())
    @assert use(shadow, false, second, readK) == 9
    @assert use(shadow, true, slow, f, 1) == 1
    Core.eval(Example, :(f(x) = 3))
    latest = push(Base.get_world_counter())
    @assert use(latest, false, slow, f, 1) == 3
    @assert Base.invoke_in_world(age, f, 1) == 1
    @assert Base.invoke_in_world(age, readK) == 8
    println("Read a card across ", length(log), " commits. Columns for f and readK: ",
            join([join(Int.(note.valid)) for note in log], " "))
end

demo()

# Two bindings can change without any world advance. A subscriber
# created between the first two edits wants a different pair of answers.
function sameage()
    age = Base.get_world_counter()
    root = Root(age)
    r = Registry(root)
    refs = (GlobalRef(Example, :left), GlobalRef(Example, :right))
    original = subscribe!(r, capture(root, refs))
    suffix = Entry[]
    function edit(stmt)
        Core.eval(Example, stmt)
        @assert Base.get_world_counter() == age
        note, changed, visits = commit!(q -> answer(age, q), r, age)
        @assert changed == 1
        push!(suffix, note)
    end
    edit(:(left = 8))
    @assert !accepts(original, suffix, r.tip)
    other = subscribe!(r, capture(r.tip, refs))
    @assert Base.invoke_in_world(age, Example.pair) == (8, 5)
    edit(:(right = 7))
    edit(:(left = 4))
    @assert !accepts(original, suffix, r.tip)
    @assert !accepts(other, @view(suffix[2:end]), r.tip)
    edit(:(right = 5))
    @assert Base.invoke_in_world(age, Example.pair) == (4, 5)
    @assert accepts(original, suffix, r.tip)
    @assert !accepts(other, @view(suffix[2:end]), r.tip)
    @assert !accepts(original, @view(suffix[1:2]), r.tip)
    @assert suffix[2].valid == [false, false]
    println("Four same-age writes. The first card recovered and the newer card did not.")
end

sameage()

# The equal-signature case also recovers on rc2. Keep both cards and
# call an already compiled client in all three worlds after deletion.
module Equal
f(x) = 1
client(x) = f(x)
end

function replacement()
    root = Root(Base.get_world_counter())
    r = Registry(root)
    qs = (Base.typesof(Equal.client, 1), Base.typesof(Equal.f, 1))
    value(w) = Base.invoke_in_world(w.age, Equal.client, 1)
    @assert value(root) == 1
    first = subscribe!(r, capture(root, qs))
    function post()
        a = Base.get_world_counter()
        note, _, _ = commit!(q -> answer(a, q), r, a)
        note
    end
    Core.eval(Equal, :(f(x) = 2))
    changed = post()
    @assert !accepts(first, [changed], r.tip)
    @assert value(r.tip) == 2
    second = subscribe!(r, capture(r.tip, qs))
    m = answer(changed.root.age, last(qs))[1]
    @assert m.sig === answer(root.age, last(qs))[1].sig
    Base.delete_method(m)
    deleted = post()
    @assert accepts(first, [changed, deleted], r.tip)
    @assert !accepts(second, [deleted], r.tip)
    values = map(value, (root, changed.root, deleted.root))
    @assert values == (1, 2, 1)
    println("Replace the same signature and delete its new method. Old client: ", values)
end

replacement()
