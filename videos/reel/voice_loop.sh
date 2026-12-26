for k in $(seq 1 25); do grep -q '^ALL' all.log && break; v/bin/python genb.py >> all.log 2> all.err; echo "run $k ended $?"; sleep 4; done; tail -2 all.log
