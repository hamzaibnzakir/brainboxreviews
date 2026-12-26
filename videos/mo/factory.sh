#!/bin/bash
# renders every film named in todo.txt that has no finished file yet, one after the other
cd "$(dirname "$0")"; while true; do n=""; for x in $(cat todo.txt); do [ -f out/$x.ok ] || { n=$x; break; }; done; [ -z "$n" ] && { sleep 10; continue; }
s=$(date +%s); python3 render.py $n > out/$n.log 2>&1 && [ -s out/$n.mp4 ] && { touch out/$n.ok; echo "$n $(( $(date +%s)-s ))s $(du -m out/$n.mp4 | cut -f1)MB $(date +%H:%M)" >> out/factory.log; } || { echo "$n FAILED" >> out/factory.log; sleep 20; }; done
