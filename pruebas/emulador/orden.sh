# o23 mapa
python3 /tmp/ver.py "Don't show again"; sleep 1; python3 /tmp/ver.py "Close"; sleep 2; adb shell input tap 53 84; sleep 3; python3 /tmp/ver.py "Map and compass"; sleep 6
bash /tmp/foto.sh; python3 /tmp/ver.py | head -40
