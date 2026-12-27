# Keep the client modules of ReimportSource intact. Vary only the path
# that their parent supplies as Source. No change to Julia's test file.
const test = readlines(joinpath(Sys.BINDIR, "../share/julia/test/rebinding.jl"))
const start = findfirst(==("module ReimportSource"), test)
finish = findnext(==("end"), test, start)
Base.include_string(Module(:Baseline), join(test[start:finish], "\n"))
const setup = join(test[start+4:start+5], "\n")
const clients = join(test[start+6:start+11], "\n")

function exercise(n, edition)
    env = Module(:Env)
    Core.set_edition(env, (1, edition))
    Base.include_string(env, setup)
    Base.include_string(env, "module Other; const a = 1; end")
    src = :Source
    for i in 1:n
        name = Symbol(:Via, i)
        Base.include_string(env, "module $name; using ..$src: a; end")
        src = name
    end
    Base.include_string(env, "module Clients; import ..$src as Source; using ..Reexporter; end")
    client = Core.eval(env, :Clients)
    Base.include_string(client, clients)
    # Shorten the old route before reading anything in a client.
    Core.eval(Core.eval(env, src), :(using ..Other: a))
    Core.eval(Core.eval(env, :Other), :(const a = 2))
    @assert Core.eval(Core.eval(env, src), :a) == 2
    for m in Core.eval(client, :ms)
        @assert Core.get_edition(m) == (1, edition)
        p = Base.lookup_binding_partition(Base.get_world_counter(), GlobalRef(m, :a))
        @assert getfield(getfield(p, :restriction), :globalref).mod === Core.eval(env, :Reexporter)
    end
    values = Core.eval(client, :(map(f -> f(), fs)))
    @assert values === (1, 1, 1, 1)
    values
end

println(VERSION)
for edition in (13,14), n in (18,19)
    println("edition 1.$edition, $n relays  ", exercise(n, edition))
end

cd(@__DIR__) do
    antt = "antt"
    run(`timeout -k 2s 105s $antt check -j 1 --process-memory 4GiB --no-cache src`)
end
