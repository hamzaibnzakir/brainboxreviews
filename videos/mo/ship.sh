#!/bin/bash
# ship.sh NAME...: checked films go to the server through the branch shorts-files, together with the plan
cd "$(dirname "$0")"; python3 plan.py > /dev/null; S=/tmp/claude-0/s/797881315269/scratchpad/ship; for n in "$@"; do cp out/$n.mp4 $S/$n.mp4; git -C $S add -f $n.mp4; done; cp c4_mo.json $S/; git -C $S add -f c4_mo.json; git -C $S -c user.name=BRAINBOX -c user.email=lurddemi@gmail.com commit -q -m "Film files"; git -C $S push -q origin shorts-files 2>&1 | grep -iE "error|reject"; echo "shipped $*"
