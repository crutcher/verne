#!/usr/bin/env bash
# Recheck the winners outside the timed pass. On a new theorem, try
# just the flag that addresses its original stop. Use an isolated copy
# so that this never replaces a proof under measurement.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
antt=${ANTT:-$HOME/.local/share/rattle-toolchains/3237c149/antt}
for pass in "${@:?give a directory containing results.tsv}"; do
    while IFS=$'\t' read -r rank call theorem rest; do
        [[ $theorem == yes ]] || continue
        project=$pass/$rank
        echo "$call"
        (cd "$project" && timeout -k 2 600 "$antt" check --no-cache -j 1 --process-memory 3GiB src/Whole.antt)
        before=$(awk -F '\t' -v rank="$rank" '$1 == rank {print $6}' "$here/before.tsv")
        [[ $before != '-' ]] || continue
        case "$before" in
            'argument type '*|'the selected signature '*|'select the arguments '*) flag=--dispatch ;;
            *) flag=--batch-tests ;;
        esac
        read -r -a args < "$project/flatten.log"
        [[ ${args[4]} == --dispatch && ${args[5]} == --batch-tests && ${args[6]} == --source ]]
        d=$(mktemp -d "${EVAL_WORK:?set EVAL_WORK}/single-XXXXXX")
        cp -R "$project"/{*.ts,base,src,antt-project.json} "$d/"
        echo "$flag alone"
        (
            cd "$d"
            export TMPDIR=$d
            timeout -k 2 600 bash -ec '
                bun flatten.ts --image ProbeImage "${@:3}"
                bun "$1/whole.ts"
                "$2" check -j 1 --process-memory 3GiB src/Whole.antt
            ' check "$here" "$antt" "$flag" "${args[@]:6}"
        )
    done < "$pass/results.tsv"
done
