# s3-descarga
rm -f /tmp/fs/*
python3 /tmp/ver.py "Qwen2.5 0.5B"; sleep 1; python3 /tmp/ver.py "Iniciar descarga"; T0=$(date +%s)
for i in $(seq 1 80); do python3 /tmp/ver.py > /tmp/n.txt; grep -qE "Todo listo|Comenzar|Empezar a usar|Entrar" /tmp/n.txt && break; sleep 3; done; echo "listo en $(( $(date +%s)-T0 )) s"; bash /tmp/clic.sh 1; cut -c1-150 /tmp/n.txt | sed -n 5,30p
python3 /tmp/mosaico.py
