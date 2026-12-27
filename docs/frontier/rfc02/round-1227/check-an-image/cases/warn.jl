baremodule Source
const origin = 17
end
baremodule Dest
const origin = 42
end
t001() = nothing
t002() = (Core._import(Dest, Source, :origin, :origin, true); nothing)
t003() = (print(stderr, "from Julia\n"); nothing)
t004() = nothing
