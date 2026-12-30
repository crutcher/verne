function f(n); x = n; i = 0; while i < 3; x = ((x << n) >> i) >>> (i - n); i = i + 1; end; x; end
