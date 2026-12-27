#!/bin/sh
# eval/all.sh v1 dev 2 [tag]  : runs the set in 6 separate processes (one shared connection made every call wait in line)
T=${4:-$1-$2}; : > runs/$T.jsonl
for i in 0 1 2 3 4 5; do node eval/run.mjs --version $1 --set $2 --runs $3 --shard $i/6 --append 1 --tag $T > runs/$T.$i.log 2>&1 & done; wait
cat runs/$T.[0-5].log | grep -v '^$' | grep -iE 'error' | head; rm -f runs/$T.[0-5].log
node eval/score.mjs runs/$T.jsonl
