# s13-reinicio
python3 /tmp/ver.py "Pregunta lo que sea…"; sleep 2; adb shell input text "recuerdame%ssacar%sal%sperro%sen%s1%sminuto"; sleep 1; adb shell input keyevent 111; sleep 1; python3 /tmp/ver.py "Enviar mensaje"; sleep 4; echo "pedido a las $(adb shell date +%T)"; adb shell input keyevent 3; sleep 2; adb reboot; sleep 5
echo "apagada; se espera a que venza"; sleep 60; timeout 280 adb wait-for-device shell 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 2; done'; echo "encendida a las $(adb shell date +%T)"
for i in $(seq 1 60); do adb shell "dumpsys notification --noredact" | grep -q "sacar al perro" && { echo "enseñado a las $(adb shell date +%T) sin abrir NIDO"; break; }; sleep 2; done; bash /tmp/foto.sh
