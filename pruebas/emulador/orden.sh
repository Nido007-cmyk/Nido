# o30 caminar
adb logcat -c; adb shell dumpsys gfxinfo team.nido.app reset > /dev/null
for i in $(seq 0 12); do L=$(python3 -c "print(32.7157-$i*0.0004)"); adb emu geo fix -117.16105 $L 10 >/dev/null; sleep 2; done
adb emu screenrecord screenshot /tmp/g/n1.png >/dev/null
for i in 1 2 3 4 5; do L=$(python3 -c "print(32.7109-0.0001*$i)"); O=$(python3 -c "print(-117.16105-$i*0.0008)"); adb emu geo fix $O $L 10 >/dev/null; sleep 3; done
adb emu screenrecord screenshot /tmp/g/n2.png >/dev/null; sleep 1
python3 /tmp/ver.py | sed -n 1,16p
convert /tmp/g/n1.png -resize 600x /tmp/n1.png; convert /tmp/g/n2.png -resize 600x /tmp/n2.png; convert /tmp/n1.png /tmp/n2.png +append captura.png
adb logcat -d | grep -i "ReactNativeJS\|ANR in\|Skipped" | cut -c1-200 | tail -5
adb shell dumpsys gfxinfo team.nido.app | grep -E "Total frames|Janky frames:|percentile" | head -5
