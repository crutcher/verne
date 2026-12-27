# The small methods from the two unknown-inputs suites, in one world.
g(x) = x - 1
f(x) = x > 0 ? x + 1 : g(x)
raise_word(n) = throw(n)

function s(n)
    r = 0
    while n > 0
        r += n
        n -= 1
    end
    r
end

function gcds(a, b)
    while a != b
        if a > b
            a -= b
        else
            b -= a
        end
    end
    a
end

function pairs(n)
    r = 0
    i = 0
    while i < n
        j = 0
        while j < i
            r += j
            j += 1
        end
        i += 1
    end
    r
end

function growing(n)
    i = 0
    total = 0
    while n > i
        i += 1
        z = s(i)
        total += z
        if i & 3 == 0
            write(stdout, UInt8(65 + (z & 15)))
        end
    end
    write(stdout, 0x0a)
    total
end

function together()
    a = f(1) * g(5)
    b = gcds(12, a)
    c = pairs(b)
    d = s(c)
    if d > 0
        write(stdout, UInt8(65 + d))
    end
    try
        raise_word(d)
    catch
        write(stdout, 0x0a)
    end
    d
end

t001() = growing(24)
t002() = together()
