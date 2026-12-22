# r13-detalle
rm -f /tmp/fs/*
adb shell input swipe 600 1600 600 300 500; sleep 2; bash /tmp/foto.sh; python3 /tmp/ver.py | cut -c1-200 | sed -n 1,70p
