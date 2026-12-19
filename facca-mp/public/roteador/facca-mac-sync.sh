#!/bin/sh
# Busca o mac.txt no site da FACCA e, se mudou, troca /root/mac.txt e roda o
# script da whitelist. Feito para OpenWrt (BusyBox/uclient-fetch).
#
# Passo a passo completo (do OpenWrt ao cron): site da FACCA, Gerência >
# Endereços MAC > Manual do roteador. O resumo:
#   1. Baixe este arquivo no roteador e deixe executável:
#        wget -O /root/facca-mac-sync.sh https://facca.app.br/roteador/facca-mac-sync.sh
#        chmod +x /root/facca-mac-sync.sh
#   2. Salve o token do roteador (gerado em Gerência > Endereços MAC):
#        echo 'TOKEN' > /root/.facca_token && chmod 600 /root/.facca_token
#   3. Teste: /root/facca-mac-sync.sh; logread -e facca-mac
#   4. Agende a cada 5 minutos:
#        echo '*/5 * * * * /root/facca-mac-sync.sh' >> /etc/crontabs/root
#        /etc/init.d/cron enable && /etc/init.d/cron restart

# ---- Ajuste aqui ----
URL="https://facca.app.br/api/routers/mac"
TOKEN_FILE="/root/.facca_token"
DEST="/root/mac.txt"
WHITELIST_SCRIPT="/root/script"   # troque pelo nome do script da whitelist
# ----------------------

TMP="/tmp/facca-mac.new"
LOCK="/tmp/facca-mac.lock"
log() { logger -t facca-mac "$*"; }

# Não roda duas vezes ao mesmo tempo
if ! mkdir "$LOCK" 2>/dev/null; then exit 0; fi
trap 'rm -rf "$LOCK" "$TMP"' EXIT

if [ ! -s "$TOKEN_FILE" ]; then
  log "sem token em $TOKEN_FILE"
  exit 1
fi
TOKEN="$(tr -d ' \r\n' < "$TOKEN_FILE")"

# O token não fica no endereço nem nos logs.
# -S mostra os cabeçalhos da resposta: em caso de erro o site diz o motivo em
# X-Facca-Erro (sem-token ou token-desconhecido), que vai para o log.
# O token vai no cabeçalho Authorization: o corpo de um POST feito pelo wget
# do OpenWrt não chegava ao site (dava 401 com o token certo).
if ! OUT="$(wget -S -T 30 -O "$TMP" --header="Authorization: Bearer $TOKEN" "$URL" 2>&1)"; then
  WHY="$(echo "$OUT" | grep -i -E 'x-facca-erro|error|bad address|not permitted|ssl' | tr -s ' \n' ' ')"
  log "falha ao buscar $URL: ${WHY:-sem resposta (internet?)}"
  exit 1
fi

# Confere o arquivo antes de usar: nunca troca por uma lista vazia ou estranha
LINES="$(grep -c . "$TMP")"
BAD="$(grep -v -E '^([0-9a-f]{2}:){5}[0-9a-f]{2}$' "$TMP" | grep -c .)"
if [ "$LINES" -eq 0 ] || [ "$BAD" -ne 0 ]; then
  log "arquivo recebido inválido ($LINES linhas, $BAD inválidas); mantive o atual"
  exit 1
fi

if [ -f "$DEST" ] && cmp -s "$TMP" "$DEST"; then
  exit 0 # nada mudou
fi

[ -f "$DEST" ] && cp "$DEST" "$DEST.bak"
cp "$TMP" "$DEST"
log "mac.txt atualizado: $LINES MACs"

# Roda o script da whitelist de dentro da pasta dele: assim um script que lê
# "mac.txt" ou "../lib/functions.sh" pelo caminho relativo também funciona.
cd "$(dirname "$WHITELIST_SCRIPT")" || exit 1
if [ -x "$WHITELIST_SCRIPT" ]; then
  "$WHITELIST_SCRIPT" && log "whitelist atualizada" || log "o script $WHITELIST_SCRIPT deu erro"
else
  sh "$WHITELIST_SCRIPT" && log "whitelist atualizada" || log "o script $WHITELIST_SCRIPT deu erro"
fi
