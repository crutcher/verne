# A type redefined to initialize every field no longer has the old zero-argument constructor (#4015).
struct S
    x
    S() = new()
end
struct S
    x
end
S()
