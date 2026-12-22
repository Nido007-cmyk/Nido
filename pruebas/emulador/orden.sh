# p14 respuesta
bash /tmp/foto.sh; python3 /tmp/ver.py | sed -n 4,40p; adb logcat -d | grep RNLlama | tail -400 > /tmp/ll.txt; wc -l < /tmp/ll.txt; grep -v prompt_tokens /tmp/ll.txt | cut -c1-200 | sort -k6 | awk '{$1=$2=$3=$4="";print}' | sort | uniq -c | sort -nr | head -20
