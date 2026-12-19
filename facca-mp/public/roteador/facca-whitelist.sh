#!/bin/sh
# Whitelist de MAC da FACCA para OpenWrt: liga o filtro de MAC nas redes Wi-Fi
# abaixo e libera só os MACs de /root/mac.txt (um por linha). O cabo continua
# funcionando para qualquer aparelho.
#
# Uso (no roteador): salve como /root/script, ajuste REDES e rode:
#   chmod +x /root/script && /root/script
# Para ver os nomes das redes do seu roteador:
#   uci show wireless | grep -E "=wifi-iface|\.ssid="

# ---- Ajuste aqui ----
REDES="default_radio0 default_radio1"   # nomes das redes Wi-Fi no uci
LISTA="/root/mac.txt"
# ----------------------

if [ ! -s "$LISTA" ]; then
  echo "Sem MACs em $LISTA: não mexi no Wi-Fi."
  exit 1
fi

for rede in $REDES; do
  if ! uci -q get "wireless.$rede" >/dev/null; then
    echo "A rede $rede não existe. Veja os nomes com: uci show wireless | grep =wifi-iface"
    exit 1
  fi
done

for rede in $REDES; do
  uci set "wireless.$rede.macfilter=allow"
  uci -q delete "wireless.$rede.maclist"
  for mac in $(cut -d" " -f1 "$LISTA"); do
    uci add_list "wireless.$rede.maclist=$mac"
  done
done

uci commit wireless
wifi reload
echo "Whitelist ligada em: $REDES ($(grep -c . "$LISTA") MACs)"
