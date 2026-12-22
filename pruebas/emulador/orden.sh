# cpu-061244
adb shell grep -m1 flags /proc/cpuinfo | tr ' ' '\n' | grep -E "avx|fma|f16c|sse4|bmi" | tr '\n' ' '; adb shell grep -m1 "model name" /proc/cpuinfo; nproc; grep -m1 "model name" /proc/cpuinfo
