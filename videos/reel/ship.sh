# ship.sh: sends every checked, finished video that has not gone yet to the server (through the GitHub branch shorts-files)
cd /home/claude/bbr-videos/videos/reel; python3 plan.py >/dev/null; S=/tmp/claude-0/s/797881315269/scratchpad/ship; k=0
for n in $(cat c4_order.txt); do m=$n/$n.mp4; [ -f $m ] && grep -q "^$n OK" factory.log factory.done 2>/dev/null || continue; cmp -s $m $S/$n.mp4 || { cp $m $S/$n.mp4; k=$((k+1)); }; done
cp c4_new.json c4_order.txt $S/; cd $S; git add -A; git -c user.name=BRAINBOX -c user.email=lurddemi@gmail.com commit -q -m "Shorts files

Co-Authored-By: Claude <noreply@anthropic.com>"; git push -q origin shorts-files 2>&1 | grep -iE "error|reject"; echo "shipped $k, total $(ls *.mp4 | wc -l)"
