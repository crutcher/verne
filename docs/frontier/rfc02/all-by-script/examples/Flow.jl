# Control flow without calls to Base. Each entry is a separate no-argument Julia method.
# Return arguments range over literals, slots and the results of statements.
t001() = 0
t002() = -1
t003() = 0x81
t004() = 0xffff
t005() = 0x80000000
t006() = 0xffffffffffffffff
t007() = 'λ'
t008() = -0.0
t009() = 1.5f0
t010() = :ready

# Slot copies, reassignment and shadowing.
t011() = (x = true; x)
t012() = (x = 1; y = x; y)
t013() = (x = 3; x = :new; x)
t014() = (x = 4; old = x; x = false; old)
t015() = (a = b = 5; a)
t016() = (a = 6; b = a; a = :used; c = b; c)
t017() = (a = 7; b = 8; tmp = a; a = b; b = tmp; a)
t018() = (a = 9; b = 10; tmp = a; a = b; b = tmp; b)
t019() = let x = :outer; let x = :inner; x; end; x; end
t020() = let x = :outside; let x = x; x; end; end

# A Boolean in a slot can choose either arm, including an early return.
t021() = (ok = true; ok ? :yes : :no)
t022() = (ok = false; ok ? 1 : 0)
t023() = (ok = true; if ok; 3; else; false; end)
t024() = (ok = false; if ok; true; else; 4; end)
t025() = (ok = true; if ok; return :seen; end; :absent)
t026() = (ok = false; if ok; return :missing; end; :found)
t027() = (ok = true; x = 1; if ok; x = 2; end; x)
t028() = (ok = false; x = 3; if ok; x = 4; end; x)
t029() = (ok = true; chosen = ok ? 5 : 6; chosen)
t030() = (ok = false; chosen = ok ? 7 : 8; chosen)

# Short circuit expressions need not return a Boolean.
t031() = (flag = true; flag && :passed)
t032() = (flag = false; flag && :skipped)
t033() = (flag = false; flag || :fallback)
t034() = (flag = true; flag || :unused)
t035() = (flag = true; flag && return 35; 0)
t036() = (flag = false; flag && return 0; 36)
t037() = (flag = true; flag || return 0; 37)
t038() = (flag = false; flag || return 38; 0)
t039() = (flag = true; flag && (flag = false); flag)
t040() = (flag = false; flag || (flag = true); flag)

# Decision tables.
t041() = (a = true; b = false; a && b ? 1 : 2)
t042() = (a = false; b = true; a || b ? 3 : 4)
t043() = (a = true; b = true; a ? (b ? 5 : 6) : 7)
t044() = (a = false; b = false; a ? 8 : (b ? 9 : 10))
t045() = (a = false; b = true; if a; :a; elseif b; :b; else; :none; end)
t046() = (a = false; b = false; if a; return 1; elseif b; return 2; end; 3)
t047() = (a = true; b = false; if a; if b; return :both; end; :left; else; :right; end)
t048() = (a = false; b = true; if a; b = false; else; a = b; end; a)
t049() = (a = true; b = true; a && b && :complete)
t050() = (a = false; b = false; a || b || :neither)

# The taken branch may change its own guard.
t051() = (open = true; if open; open = false; end; open ? 1 : 2)
t052() = (empty = false; empty || (empty = true); empty ? :done : :waiting)
t053() = (a = false; b = true; a = a ? a : b; a && b)
t054() = (a = true; b = false; b = a ? a : b; a || b)
t055() = (a = true; if a; x = 55; else; x = 0; end; x)
t056() = (a = false; if a; x = 0; else; x = 56; end; x)
t057() = (a = true; b = false; if a && b; a = false; else; b = a; end; b)
t058() = (a = false; b = false; if a || b; b = true; else; a = :none; end; a)
t059() = (a = true; b = true; if a; b = false; end; b && return 0; 59)
t060() = (a = false; b = true; if b; a = :changed; end; a)

# Zero, one or two trips without an arithmetic counter.
t061() = (again = false; x = 61; while again; x = 0; break; end; x)
t062() = (again = true; while again; again = false; end; again)
t063() = (again = true; x = 0; while again; x = 63; again = false; end; x)
t064() = (again = true; while again; return :inside; end; :after)
t065() = (again = false; while again; return :inside; end; :after)
t066() = (x = false; while true; x = true; break; end; x)
t067() = (a = true; b = true; while a; a = b; b = false; end; b)
t068() = (a = true; b = false; while a; if b; break; end; b = true; end; b)
t069() = (a = true; b = false; while a; if b; return 69; end; b = true; end; 0)
t070() = (a = true; b = true; while a; if b; b = false; continue; end; a = false; end; a)

# An inner loop may leave its caller a new value.
t071() = (a = true; b = true; while a; while b; b = false; end; a = b; end; a)
t072() = (a = true; b = false; while a; while b; return 0; end; break; end; 72)
t073() = (a = true; b = true; while a; while b; return 73; end; break; end; 0)
t074() = (a = true; b = true; while a; while b; a = false; break; end; end; b)
t075() = (a = true; while a; let b = a; a = false; b && break; end; end; a)
t076() = (a = false; while true; a && break; a = true; end; a)
t077() = (a = true; while true; a || return :done; a = false; end)
t078() = (a = true; x = :first; while a; a = false; x = :last; continue; end; x)
t079() = (a = true; b = true; while a && b; b = false; end; a)
t080() = (a = false; b = true; while a || b; b = false; end; b)

# Local scopes and chained conditions.
t081() = let x = 81; y = let x = :inner; x; end; y; end
t082() = let x = :initial; let y = x; x = :changed; end; x; end
t083() = let a = false, b = true; a && b || :choose; end
t084() = let a = true, b = false; a || b && :other; end
t085() = let x = 85, y = x; x = 0; y; end
t086() = let x = 86; if true; let x = :shadow; return x; end; end; x; end
t087() = let x = 87; local z; z = x; return z; end
t088() = let ok = true; (ok ? false : true) ? :left : :right; end
t089() = let ok = false; (ok ? ok : true) && return :go; :stay; end
t090() = let x = :one; let y = x; let z = y; z; end; end; end

# Exits across protected blocks.
t091() = try; 91; catch; 0; end
t092() = try; return :early; catch; :failed; end
t093() = (x = 93; try; x = :changed; catch; x = 0; end; x)
t094() = (x = false; try; x = true; finally; x = false; end; x)
t095() = (x = 95; try; return x; finally; x = 0; end)
t096() = (x = 0; try; x = 1; finally; x = 96; end; x)
t097() = (a = true; try; if a; return :ok; end; catch; return :error; end; :other)
t098() = (a = false; try; if a; return :miss; end; a = true; catch; return false; end; a)
t099() = (a = true; while a; try; break; catch; return :caught; end; end; :left)
t100() = (x = 100; try; try; return x; catch; return :inner; end; catch; return :outer; end)
