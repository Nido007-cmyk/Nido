# p10 perfil
nproc; adb shell nproc; adb root; sleep 3; adb wait-for-device
P=$(adb shell pidof team.nido.app); echo pid $P
adb shell top -H -b -n 2 -d 4 -p $P | tail -n +8 | sort -k9 -nr | head -14
adb shell which simpleperf
adb shell "simpleperf record -p $P --duration 12 -g -f 500 -o /data/local/tmp/perf.data" 2>&1 | tail -3
adb shell "simpleperf report -i /data/local/tmp/perf.data --sort comm,dso,symbol -n --max-stack 1" 2>/dev/null | head -50
