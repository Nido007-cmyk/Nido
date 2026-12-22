# s9-registro
adb shell pidof team.nido.app; adb shell getprop persist.sys.locale; adb shell date
adb logcat -d -v time | grep -E "ReactNativeJS|team.nido.app" | grep -vE "deprecated|extracted|progress:|InputDispatcher|WindowManager|SurfaceFlinger|VRI|BufferQueue|HWUI" | grep -E "10:0[2-7]:" | cut -c1-260 | tail -40
