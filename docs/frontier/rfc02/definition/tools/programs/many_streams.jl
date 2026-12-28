# Files through `open`, `readline`, `write` and `rm`. Each program starts in a clean folder, and no two name the same file.
t001() = (s = open("a", "w"); println(isopen(s)); close(s); println(isopen(s)))
t002() = (s = open("b", "w+"); println(isreadable(s), iswritable(s)); close(s))
t003() = (s = open("c", "w"); println(isreadable(s), iswritable(s)); close(s))
t004() = (write("d", ""); s = open("d"); println(isreadable(s), iswritable(s)); close(s))
t005() = (s = open("e", "w+"); close(s); close(s); println(isreadable(s), iswritable(s)))
t006() = (s = open("f", "w"; lock=false); println(write(s, "αβ")); close(s))
t007() = (s = open("g", "w"); t = open("h", "w"); close(s); println(isopen(t), isopen(s)); close(t))
t008() = (write("i", "old"); s = open("i", "w"); close(s); println(readline("i") == ""))
t009() = (write("j", "ab"); s = open("j", "a"); write(s, "c"); close(s); println(readline("j")))
t010() = (write("k", "abc"); s = open("k", "r+"); write(s, "d"); close(s); println(readline("k")))
t011() = (write("λ", "abc\n"); println(readline("λ")))
t012() = (write("l", "a\r\nb"); println(readline("l", keep=true)))
t013() = (write("m", "a\r\n"); println(readline("m")))
t014() = (write("n", "a\rb"); println(readline("n")))
t015() = (write("o", "\n"); println(readline("o") == ""))
t016() = (write("p", "x\ny"); s = open("p"); println(readline(s), eof(s), readline(s), eof(s)); close(s))
t017() = (write("q", "a\0b"); println(readline("q")))
t018() = (write("r", "a"); s = open("r"); close(s); t = open("r"); println(isopen(s), isopen(t)); close(t))
t019() = (write("s", "hi"); rm("s"); println(isfile("s")))
t020() = (s = open("t", "a+"); println(isopen(s), isreadable(s), iswritable(s)); close(s))
t021() = (write("u", "abc"); println(mtime("u") > 0, ctime("u") == mtime("u"), mtime("u") <= time()))
t022() = (write("v", "abc"); s = stat("v"); println(filesize(s), " ", string(s.mode; base=8), " ", s.nlink, " ", s.blocks, " ", s.blksize))
t023() = (s = open("w", "w"); println(filesize("w")); close(s))
t024() = (s = open("x", "w"); write(s, "xyz"); println(filesize("x")); close(s))                              # 0: the bytes are in the buffer. Refused here
t025() = (s = open("y", "w"); write(s, "xyz"); println(read("y", String) == ""); close(s))                    # refused
t026() = (s = open("z", "w"); t = open("z", "w"); write(s, "123"); write(t, "ab"); close(t); close(s); println(readline("z")))  # refused
t027() = (write("aa", "1\n2\n"); s = open("aa"); readline(s); write("aa", "1\n3\n"); println(readline(s)); close(s))            # refused
t028() = (write("ab", "one\ntwo\n"); s = open("ab", "r+"); write(s, "QQ"); println(readline(s)); write(s, "X"); println(readline(s)); close(s); println(readline("ab")))
t029() = (s = open("ac", "w"); write(s, "a"); rm("ac"); println(isfile("ac")); close(s))                      # refused
t030() = (write("ad", "a"); s = open("ad"); t = open("ad"); println(readline(s), readline(t)); close(s); rm("ad"); println(isopen(t)); close(t))
