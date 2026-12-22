# s11-espanol
rm -f /tmp/fs/*
adb shell am force-stop team.nido.app; adb shell am start -W -n team.nido.app/.MainActivity | grep TotalTime; sleep 6; python3 /tmp/ver.py | cut -c1-140 | head -16; bash /tmp/clic.sh 1
python3 /tmp/ver.py "Continue without" 0 parte; sleep 3; python3 /tmp/ver.py "Settings"; sleep 2; python3 /tmp/ver.py "Language"; sleep 2; python3 /tmp/ver.py "Español" 0 parte; sleep 3; bash /tmp/clic.sh 2
adb shell input tap 120 1812; sleep 2; python3 /tmp/ver.py | cut -c1-120 | tail -16; bash /tmp/clic.sh 3; python3 /tmp/mosaico.py
