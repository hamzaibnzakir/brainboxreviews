#!/bin/bash
# sheet.sh NAME...: one picture with frames of every finished film, to check it before it is shipped
cd "$(dirname "$0")/out"; I=""; k=0; F=""; for n in "$@"; do ffmpeg -nostdin -y -v error -i $n.mp4 -vf "fps=3,scale=120:-2,tile=22x3" -frames:v 1 s_$n.jpg; I="$I -i s_$n.jpg"; F="$F[$k]"; k=$((k+1)); done; [ $k -gt 1 ] && ffmpeg -nostdin -y -v error $I -filter_complex "${F}vstack=inputs=$k" z1.jpg || cp s_$1.jpg z1.jpg; for n in "$@"; do ffmpeg -nostdin -i $n.mp4 -af ebur128 -f null - 2>&1 | grep " I:" | tail -1 | sed "s/^/$n/"; done
