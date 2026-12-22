# o22 mapa otra vez
python3 /tmp/ver.py "Continue without gate"; sleep 4; adb shell input tap 53 84; sleep 2; python3 /tmp/ver.py "Map and compass"; sleep 5
adb shell input swipe 600 1700 600 500 400; sleep 2; bash /tmp/foto.sh; python3 /tmp/ver.py | head -60
