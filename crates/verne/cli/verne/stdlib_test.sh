#!/bin/sh
# `verne_lib` finds the pinned stdlib with no VERNE_STDLIB (#2967): in RUNFILES_DIR's tree, as under a
# test or `bazel run`; and beside itself, `ARGV0.runfiles`, by an absolute and a relative path, as a
# `bazel-bin` binary run by its path. `using LibUV_jll` loads two packages, since LibUV_jll's
# `using Base, Libdl` loads Libdl. A run passes when it read the package: it prints 1, or it stops inside
# the package with a report that names the stdlib's path. A VERNE_STDLIB with no packages refuses the
# load (R4101), which shows the runs above didn't pass by finding nothing.
# Usage: stdlib_test.sh VERNE_LIB (a rootpath, under RUNFILES_DIR's _main/).
set -u
bin=$RUNFILES_DIR/_main/$1
tmp=${TEST_TMPDIR:-$(mktemp -d)}
prog=$tmp/using.jl
printf 'using LibUV_jll\nprintln(1)\n' > "$prog"
fails=0

# check NAME ROOT CMD...: runs CMD on the program; passes when it read LibUV_jll under ROOT.
check() {
  name=$1 root=$2
  shift 2
  out=$("$@" "$prog" 2>"$tmp/err")
  status=$?
  err=$(cat "$tmp/err")
  if [ "$status" -eq 0 ] && [ "$out" = 1 ] && [ -z "$err" ]; then
    echo "ok   $name: ran"
  elif printf '%s' "$err" | grep -qF "in expression starting at $root/LibUV_jll/src/LibUV_jll.jl:" \
    && ! printf '%s' "$err" | grep -qF '[R4101]'; then
    echo "ok   $name: read $root/LibUV_jll"
  else
    echo "FAIL $name: status $status, stdout '$out', stderr:"
    printf '%s\n' "$err"
    fails=$((fails + 1))
  fi
}

check "RUNFILES_DIR" "$RUNFILES_DIR/_main/bazel/julia/stdlib" env -u VERNE_STDLIB "$bin"

# A binary beside its own runfiles tree, as bazel-bin has it: VERNE.runfiles/_main/bazel/julia/stdlib.
mkdir -p "$tmp/bin"
ln -sf "$bin" "$tmp/bin/verne"
ln -sfn "$RUNFILES_DIR" "$tmp/bin/verne.runfiles"
check "ARGV0.runfiles" "$tmp/bin/verne.runfiles/_main/bazel/julia/stdlib" \
  env -u VERNE_STDLIB -u RUNFILES_DIR -u RUNFILES_MANIFEST_FILE "$tmp/bin/verne"
check "relative ARGV0.runfiles" "$tmp/./bin/verne.runfiles/_main/bazel/julia/stdlib" \
  sh -c 'cd "$1" && shift && exec env -u VERNE_STDLIB -u RUNFILES_DIR -u RUNFILES_MANIFEST_FILE ./bin/verne "$@"' sh "$tmp"

mkdir -p "$tmp/empty"
VERNE_STDLIB=$tmp/empty "$bin" "$prog" >/dev/null 2>"$tmp/err"
if grep -qF '[R4101]' "$tmp/err"; then
  echo "ok   VERNE_STDLIB with no packages: refused (R4101)"
else
  echo "FAIL VERNE_STDLIB with no packages: not R4101:"
  cat "$tmp/err"
  fails=$((fails + 1))
fi
exit "$fails"
