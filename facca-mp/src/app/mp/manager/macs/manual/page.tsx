import Link from "next/link";
import { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import CommandBlock from "./commandBlock";

export const metadata = { title: "Manual do roteador" };

const SITE = "https://facca.app.br";

const Step = ({ n, title, children }: { n: number; title: string; children: ReactNode }) => (
  <Card className="space-y-3 p-4 text-sm">
    <h2 className="font-semibold">
      {n}. {title}
    </h2>
    {children}
  </Card>
);

const Code = ({ children }: { children: ReactNode }) => (
  <code className="rounded bg-secondary px-1 font-mono text-xs">{children}</code>
);

// Passo a passo para deixar um roteador novo buscando o mac.txt sozinho.
const RouterManualPage = () => (
  <div className="mx-2 mt-4 space-y-4 lg:mx-auto lg:max-w-3xl">
    <h1 className="text-center text-lg font-bold">MANUAL DO ROTEADOR</h1>
    <p className="text-sm text-muted-foreground">
      Do roteador de fábrica até ele atualizar a whitelist de MAC sozinho a cada 5 minutos. Os
      comandos rodam no roteador, por SSH (<Code>ssh root@IP-DO-ROTEADOR</Code>). Volte para{" "}
      <Link href="/mp/manager/macs" className="underline">
        Endereços MAC
      </Link>{" "}
      para gerar o token.
    </p>

    <Step n={1} title="Instalar o OpenWrt">
      <p>
        Procure o modelo e a versão de hardware do roteador (etiqueta embaixo dele) no{" "}
        <a
          href="https://firmware-selector.openwrt.org/"
          target="_blank"
          rel="noreferrer"
          className="underline"
        >
          Firmware Selector do OpenWrt
        </a>
        . Baixe a imagem <strong>Factory</strong> e envie pela página de atualização de firmware do
        próprio roteador. Se ele já tem OpenWrt, use a imagem <strong>Sysupgrade</strong> em Sistema
        &gt; Backup / Flash Firmware.
      </p>
      <p>
        Ligue o computador na porta LAN por cabo e abra <Code>http://192.168.1.1</Code>. Defina a
        senha do root em Sistema &gt; Administração: o SSH usa essa mesma senha.
      </p>
    </Step>

    <Step n={2} title="Ligar na rede e conferir a internet">
      <p>
        O roteador da FACCA fica como ponto de acesso: a porta LAN dele vai numa porta do roteador
        principal. Faça isto antes de ligá-lo na rede, só com o computador no cabo, porque os dois
        roteadores começam em 192.168.1.1. Troque os valores de exemplo: um IP livre da rede
        principal, o IP do roteador principal (gateway) e um DNS.
      </p>
      <CommandBlock>{`uci set network.lan.ipaddr='192.168.1.2'
uci set network.lan.gateway='192.168.1.1'
uci add_list network.lan.dns='8.8.8.8'
uci commit network
uci set dhcp.lan.ignore='1'
uci commit dhcp
/etc/init.d/network restart`}</CommandBlock>
      <p>
        O DHCP fica desligado porque quem entrega os endereços é o roteador principal. Depois disso
        o roteador passa a responder no IP novo. Ligue-o na rede e confira a internet e o HTTPS:
      </p>
      <CommandBlock>{`ping -c 3 facca.app.br
wget -q -O - ${SITE}/roteador/facca-whitelist.sh | head -3`}</CommandBlock>
      <ul className="list-disc space-y-1 pl-5">
        <li>
          <Code>bad address</Code> no ping ou <Code>Operation not permitted</Code> no wget: falta
          DNS. Rode de novo as linhas do <Code>dns</Code> e do <Code>gateway</Code> acima.
        </li>
        <li>
          Erro de SSL no wget: instale o suporte a HTTPS com{" "}
          <Code>opkg update &amp;&amp; opkg install libustream-mbedtls ca-bundle</Code> (num OpenWrt
          que usa apk: <Code>apk update &amp;&amp; apk add libustream-mbedtls ca-bundle</Code>
          ).
        </li>
      </ul>
    </Step>

    <Step n={3} title="Criar o Wi-Fi e achar o nome das redes">
      <p>
        Crie e ligue as redes Wi-Fi em Rede &gt; Wireless (nome, senha). Depois veja como cada rede
        se chama no uci: é o nome entre <Code>wireless.</Code> e <Code>=wifi-iface</Code>, por
        exemplo <Code>default_radio0</Code> ou <Code>wifinet3</Code>.
      </p>
      <CommandBlock>{`uci show wireless | grep -E "=wifi-iface|\\.ssid="`}</CommandBlock>
    </Step>

    <Step n={4} title="Script da whitelist">
      <p>
        Este script liga o filtro de MAC nas redes escolhidas e libera só os MACs do{" "}
        <Code>/root/mac.txt</Code>. Baixe o modelo e troque <Code>REDES=</Code> pelos nomes do passo
        3 (separados por espaço). Se o roteador já tem o seu <Code>/root/script</Code>, pode
        mantê-lo.
      </p>
      <CommandBlock>{`wget -O /root/script ${SITE}/roteador/facca-whitelist.sh
chmod +x /root/script
vi /root/script`}</CommandBlock>
      <p>
        Cuidado: com a whitelist ligada, só os MACs aprovados entram no Wi-Fi. O cabo continua
        funcionando para qualquer aparelho, então mantenha um jeito de entrar por cabo.
      </p>
    </Step>

    <Step n={5} title="Token do roteador">
      <p>
        Em{" "}
        <Link href="/mp/manager/macs" className="underline">
          Endereços MAC
        </Link>
        , no quadro Roteadores, digite o nome do roteador e toque em Adicionar. O site mostra uma
        vez só o comando que salva o token em <Code>/root/.facca_token</Code>: copie e rode no
        roteador. Perdeu o token? Toque em Novo token.
      </p>
    </Step>

    <Step n={6} title="Script que busca o mac.txt">
      <p>
        Ele busca a lista no site com o token e, quando a lista muda, troca o{" "}
        <Code>/root/mac.txt</Code> e roda o <Code>/root/script</Code>. Baixe e teste:
      </p>
      <CommandBlock>{`wget -O /root/facca-mac-sync.sh ${SITE}/roteador/facca-mac-sync.sh
chmod +x /root/facca-mac-sync.sh
/root/facca-mac-sync.sh
logread -e facca-mac | tail -5
uci show wireless | grep macfilter`}</CommandBlock>
      <p>
        Na primeira vez o log mostra <Code>mac.txt atualizado</Code> e{" "}
        <Code>whitelist atualizada</Code>, e cada rede do passo 3 aparece com{" "}
        <Code>macfilter=&apos;allow&apos;</Code>. Se o script da whitelist tem outro nome, troque{" "}
        <Code>WHITELIST_SCRIPT=</Code> no começo do <Code>facca-mac-sync.sh</Code>.
      </p>
    </Step>

    <Step n={7} title="Agendar a cada 5 minutos">
      <CommandBlock>{`echo '*/5 * * * * /root/facca-mac-sync.sh' >> /etc/crontabs/root
/etc/init.d/cron enable
/etc/init.d/cron restart`}</CommandBlock>
      <p>
        Rode só uma vez: cada repetição acrescenta outra linha. Confira com{" "}
        <Code>cat /etc/crontabs/root</Code>. Em alguns minutos o quadro Roteadores mostra a hora da
        última busca.
      </p>
    </Step>

    <Step n={8} title="Se algo não funcionar">
      <ul className="list-disc space-y-1 pl-5">
        <li>
          Sem nada novo no log: é normal quando a lista não mudou. Para forçar, apague a cópia e
          rode de novo: <Code>rm /root/mac.txt; /root/facca-mac-sync.sh</Code>.
        </li>
        <li>
          <Code>HTTP error 401</Code>: o site não aceitou o token. Compare o fim do arquivo (
          <Code>tail -c 5 /root/.facca_token</Code>) com o <Code>token …XXXX</Code> do roteador no
          quadro Roteadores de facca.app.br. Um token gerado numa prévia de teste do site não vale
          no site de verdade. Se não bater, gere um Novo token em facca.app.br e rode o comando que
          aparece. Se bater, o log da Vercel diz o motivo (procure por routers/mac).
        </li>
        <li>
          <Code>bad address</Code> no ping ou <Code>Operation not permitted</Code> no wget: falta
          DNS. Rode de novo as linhas do <Code>dns</Code> e do <Code>gateway</Code> acima.
        </li>
        <li>
          Erro de SSL no wget: instale o suporte a HTTPS com{" "}
          <Code>opkg update &amp;&amp; opkg install libustream-mbedtls ca-bundle</Code> (num OpenWrt
          que usa apk: <Code>apk update &amp;&amp; apk add libustream-mbedtls ca-bundle</Code>
          ).
        </li>
      </ul>
    </Step>

    <Step n={3} title="Criar o Wi-Fi e achar o nome das redes">
      <p>
        Crie e ligue as redes Wi-Fi em Rede &gt; Wireless (nome, senha). Depois veja como cada rede
        se chama no uci: é o nome entre <Code>wireless.</Code> e <Code>=wifi-iface</Code>, por
        exemplo <Code>default_radio0</Code> ou <Code>wifinet3</Code>.
      </p>
      <CommandBlock>{`uci show wireless | grep -E "=wifi-iface|\\.ssid="`}</CommandBlock>
    </Step>

    <Step n={4} title="Script da whitelist">
      <p>
        Este script liga o filtro de MAC nas redes escolhidas e libera só os MACs do{" "}
        <Code>/root/mac.txt</Code>. Baixe o modelo e troque <Code>REDES=</Code> pelos nomes do passo
        3 (separados por espaço). Se o roteador já tem o seu <Code>/root/script</Code>, pode
        mantê-lo.
      </p>
      <CommandBlock>{`wget -O /root/script ${SITE}/roteador/facca-whitelist.sh
chmod +x /root/script
vi /root/script`}</CommandBlock>
      <p>
        Cuidado: com a whitelist ligada, só os MACs aprovados entram no Wi-Fi. O cabo continua
        funcionando para qualquer aparelho, então mantenha um jeito de entrar por cabo.
      </p>
    </Step>

    <Step n={5} title="Token do roteador">
      <p>
        Em{" "}
        <Link href="/mp/manager/macs" className="underline">
          Endereços MAC
        </Link>
        , no quadro Roteadores, digite o nome do roteador e toque em Adicionar. O site mostra uma
        vez só o comando que salva o token em <Code>/root/.facca_token</Code>: copie e rode no
        roteador. Perdeu o token? Toque em Novo token.
      </p>
    </Step>

    <Step n={6} title="Script que busca o mac.txt">
      <p>
        Ele busca a lista no site com o token e, quando a lista muda, troca o{" "}
        <Code>/root/mac.txt</Code> e roda o <Code>/root/script</Code>. Baixe e teste:
      </p>
      <CommandBlock>{`wget -O /root/facca-mac-sync.sh ${SITE}/roteador/facca-mac-sync.sh
chmod +x /root/facca-mac-sync.sh
/root/facca-mac-sync.sh
logread -e facca-mac | tail -5
uci show wireless | grep macfilter`}</CommandBlock>
      <p>
        Na primeira vez o log mostra <Code>mac.txt atualizado</Code> e{" "}
        <Code>whitelist atualizada</Code>, e cada rede do passo 3 aparece com{" "}
        <Code>macfilter=&apos;allow&apos;</Code>. Se o script da whitelist tem outro nome, troque{" "}
        <Code>WHITELIST_SCRIPT=</Code> no começo do <Code>facca-mac-sync.sh</Code>.
      </p>
    </Step>

    <Step n={7} title="Agendar a cada 5 minutos">
      <CommandBlock>{`echo '*/5 * * * * /root/facca-mac-sync.sh' >> /etc/crontabs/root
/etc/init.d/cron enable
/etc/init.d/cron restart`}</CommandBlock>
      <p>
        Rode só uma vez: cada repetição acrescenta outra linha. Confira com{" "}
        <Code>cat /etc/crontabs/root</Code>. Em alguns minutos o quadro Roteadores mostra a hora da
        última busca.
      </p>
    </Step>

    <Step n={8} title="Se algo não funcionar">
      <ul className="list-disc space-y-1 pl-5">
        <li>
          Sem nada novo no log: é normal quando a lista não mudou. Para forçar, apague a cópia e
          rode de novo: <Code>rm /root/mac.txt; /root/facca-mac-sync.sh</Code>.
        </li>
        <li>
          <Code>token-desconhecido</Code> (erro 401): o token do roteador não é o que está salvo no
          site. Compare o fim do arquivo (<Code>tail -c 5 /root/.facca_token</Code>) com o{" "}
          <Code>token …XXXX</Code> do roteador no quadro Roteadores de facca.app.br. Um token gerado
          numa prévia de teste do site não vale no site de verdade. Se não bater, gere um Novo token
          em facca.app.br e rode o comando que aparece.
        </li>
        <li>
          <Code>sem-token</Code> (erro 401): o token não chegou ao site. Confira se o arquivo{" "}
          <Code>/root/.facca_token</Code> tem o token.
        </li>
        <li>
          <Code>bad address</Code> ou <Code>not permitted</Code>: falta DNS ou internet. Confira o
          passo 2.
        </li>
        <li>
          <Code>sem token em /root/.facca_token</Code>: refaça o passo 5.
        </li>
        <li>
          Lista atualizada mas o Wi-Fi não filtra: confira <Code>REDES=</Code> no{" "}
          <Code>/root/script</Code> e o <Code>macfilter</Code> do passo 6.
        </li>
      </ul>
    </Step>
  </div>
);

export default RouterManualPage;
