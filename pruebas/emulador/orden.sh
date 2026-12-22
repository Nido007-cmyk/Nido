# o25 bajar San Diego
adb logcat -c; adb shell dumpsys gfxinfo team.nido.app reset > /dev/null
python3 /tmp/ver.py "Download (380 MiB)"; T0=$(date +%s)
mkdir -p /tmp/g; rm -f /tmp/g/*
for i in $(seq 1 30); do sleep 3; adb emu screenrecord screenshot /tmp/g/$(printf %02d $i).png > /dev/null; adb logcat -d | grep -q "sha256 verified\|installed map\|ReactNativeJS.*verif" && V=1; [ -n "$V" ] && [ $i -gt 6 ] && N=$((N+1)); [ "${N:-0}" -ge 5 ] && break; done
echo "duró $(( $(date +%s)-T0 )) s"
adb logcat -d | grep -i "ReactNativeJS\|ANR in\|Skipped\|FATAL\|not responding" | grep -v "progress:" | cut -c1-260 | tail -14
adb shell dumpsys gfxinfo team.nido.app | grep -E "Total frames|Janky frames:|percentile" | head -8
cd /tmp/g; L=$(ls *.png | tail -9); K=0; for f in $L; do convert $f -resize 400x s_$f; done; montage $(for f in $L; do echo s_$f; done) -tile 3x -geometry +4+4 /tmp/m.png; cp /tmp/m.png $OLDPWD/captura.png
