# p18 brujula
sleep 4; python3 /tmp/ver.py | grep -i "norte\|°"; adb emu sensor set magnetic-field 0:-20:-40 ; adb emu sensor set acceleration 0:0:9.8; sleep 3; python3 /tmp/ver.py | grep -i "norte\|°"; adb emu sensor set magnetic-field 20:10:-40; sleep 3; python3 /tmp/ver.py | grep -i "norte\|°"; bash /tmp/foto.sh
