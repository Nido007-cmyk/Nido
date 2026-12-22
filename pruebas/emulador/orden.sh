# r7-voz-con-permiso
rm -f /tmp/fs/*
python3 /tmp/ver.py "CANCELAR"; sleep 1; adb shell pm grant team.nido.app android.permission.RECORD_AUDIO; adb shell pm grant team.nido.app android.permission.CAMERA; sleep 1
python3 /tmp/ver.py "Dictar por voz"; sleep 5; bash /tmp/clic.sh 1; python3 /tmp/ver.py | cut -c1-260 | grep -v "Chat \|Emergencia\|Biblioteca" | tail -14
adb shell input keyevent 4; sleep 2
echo ---- conv; python3 /tmp/ver.py "Modo conversación" 0 1; sleep 5; bash /tmp/clic.sh 2; python3 /tmp/ver.py | cut -c1-260 | head -14
adb shell input keyevent 4; sleep 2
echo ---- foto; python3 /tmp/ver.py "Añadir una foto" 0 1; sleep 4; bash /tmp/clic.sh 3; python3 /tmp/ver.py | cut -c1-260 | head -14
python3 /tmp/mosaico.py
