#!/usr/bin/env bash
# Keep the original line number within each optimized method. Include
# every conditional branch so a bounds error path can be traced.
set -euo pipefail
for file in "$1"/{P,F,S}*.ll; do
  echo "== ${file##*/} =="
  awk '/icmp |br i1|load i64,|store i64 |@j_.*[Bb]ounds|@j_(mapreduce_impl|issubset)_/ {print NR, $0}' "$file"
done
