# o3 foto
cat > /tmp/foto.sh <<'F'
rm -f /tmp/f/*.png; mkdir -p /tmp/f; adb emu screenrecord screenshot /tmp/f/x.png >/dev/null; sleep 1; cp /tmp/f/*.png captura.png 2>/dev/null || adb exec-out screencap -p > captura.png
F
bash /tmp/foto.sh; ls -la /tmp/f captura.png; adb emu help | head -5
