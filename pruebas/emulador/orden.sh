# o11 emergencia fotos
adb shell input tap 300 1834; for i in 1 2 3 4 5 6; do sleep 1.5; adb emu screenrecord screenshot /tmp/f/t$i.png >/dev/null; done; sleep 1; ls -la /tmp/f
cd /tmp/f; for i in 1 2 3 4 5 6; do convert t$i.png -resize 300x t$i.s.png; done; convert t1.s.png t2.s.png t3.s.png +append /tmp/a.png; convert t4.s.png t5.s.png t6.s.png +append /tmp/b.png; convert /tmp/a.png /tmp/b.png -append $OLDPWD/captura.png
