function f(n); s = 2; x = s; while 0 < n; if (x & 1) == 0; x = div(x, 2); else; x = 3 * x + 1; end; if x == 1; s = s + 1; x = s; end; n = n - 1; end; s - 2; end
