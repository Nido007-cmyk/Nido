# r3-pestanas
rm -f /tmp/fs/*
adb shell input tap 840 1812; sleep 3; bash /tmp/clic.sh 1; python3 /tmp/ver.py | cut -c1-140 | head -50
adb shell input swipe 600 1500 600 400 400; sleep 2; bash /tmp/clic.sh 2
echo ---- sos; adb shell input tap 360 1812; sleep 3; bash /tmp/clic.sh 3
adb shell input tap 600 1812; sleep 3; bash /tmp/clic.sh 4
python3 /tmp/mosaico.py
