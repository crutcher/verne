#!/bin/bash
# yardstick.py uses different defaults for the exporter. Keep one profile.
set -eu
case "$1 $2 $3 $4 $5" in
  "-O0 --startup-file=no --threads=1,0 -C x86-64"|"-O1 --startup-file=no --threads=1,0 -C x86-64") shift 5 ;;
  *) exit 64 ;;
esac
# The lowering step already ran the program in lowered/. Start clean.
if [[ $2 == --batch ]]; then cd ../export; fi
exec "$RC2" -O1 --startup-file=no --threads=1 -C x86-64 "$@"
