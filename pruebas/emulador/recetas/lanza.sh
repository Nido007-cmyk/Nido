cd /home/claude/emu6; git add -A pruebas; git commit -qm "Emulador: ${1:-órdenes}"; git push -q origin HEAD:refs/heads/pruebas/emulador-extremo6 2>&1 | grep -v remote; git log --oneline -1
