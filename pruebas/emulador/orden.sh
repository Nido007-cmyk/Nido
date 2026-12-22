# p11 reabrir
adb shell am force-stop team.nido.app; sleep 1; adb logcat -c; adb shell am start -W -n team.nido.app/.MainActivity | grep TotalTime; sleep 20; bash /tmp/foto.sh; python3 /tmp/ver.py | head -30
adb logcat -d | grep -iE "truncat|ctx_shift|context full|n_ctx|RNLlama" | cut -c1-220 | tail -20
