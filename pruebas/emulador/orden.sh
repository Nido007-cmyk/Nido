# s10-registro
adb logcat -d -v time | grep -E "ReactNativeJS" | grep -vE "deprecated|extracted|progress:" | cut -c1-220 | tail -30
adb logcat -d -v time | grep -E "10:0[1-4]:" | grep -E "ActivityTaskManager|wm_|Configuration|relaunch|ActivityManager.*nido|Force stopping|Killing" | cut -c1-240 | tail -30
