This is a [Next.js](https://nextjs.org/) project bootstrapped with [`create-next-app`](https://github.com/vercel/next.js/tree/canary/packages/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/basic-features/font-optimization) to automatically optimize and load Inter, a custom Google Font.

## Login de teste (sem Google)

Fora da produção dá para entrar com uma conta genérica, como **usuário comum** ou como **gerente**, na página `/dev-login`. Ele só liga com as duas variáveis abaixo, e nunca em produção (`VERCEL_ENV=production`), mesmo com elas definidas:

```
DEV_LOGIN_ENABLED=true
DEV_LOGIN_PASSWORD=uma-senha-so-para-testes
```

- **Local:** coloque as duas no `.env` e rode `npm run dev`.
- **Vercel:** em Settings > Environment Variables, crie as duas marcando **só Preview**. Atenção: se a prévia usa o mesmo `DATABASE_URL` da produção, a conta de gerente de teste mexe nos dados reais. Use um banco separado para Preview antes de ligar.

As contas criadas são `teste-usuario@facca.local` e `teste-gerente@facca.local`.

## Testes

Os testes ficam em `tests/` e usam um banco Postgres **só para testes**, porque eles apagam todos os dados antes de cada teste. Por segurança, eles só rodam com `TEST_DATABASE_URL` e o nome do banco precisa conter `test`.

```bash
# com um Postgres local, por exemplo via Docker:
docker run -d --name facca-test-db -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB=facca_test -p 5432:5432 postgres:16

TEST_DATABASE_URL=postgresql://postgres@localhost:5432/facca_test npm test
```

No GitHub, os testes rodam sozinhos em cada PR e em cada push na `main` e na `develop` (`.github/workflows/tests.yml`).

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js/) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/deployment) for more details.

## Área FACCA (/facca)

- Qualquer pessoa logada vê as mensalidades do ano de todos os membros.
  Quem tem a conta ligada a um membro vê as próprias mensalidades e
  registra afastamentos.
- Mensalidade do mês = (valor do mês / 30) × (30 − dias afastado), só nos
  meses em que a pessoa é membro e depois que o mês começou. Afastamento
  que cobre o mês inteiro conta 30 dias. Regras em `src/lib/faccaFees.ts`.
- Afastamento registrado pelo próprio membro só desconta depois que um
  gerente aprova; a tela do membro não mostra essa situação.
- Gerência em `/facca/manager`: membros (período e conta do site),
  afastamentos e valor da mensalidade de cada mês (padrão R$ 50).
- Saldo inicial: no fim do ano, o gerente envia a planilha em .xlsx em
  `/facca/manager/opening`; o saldo final (coluna SALDO da aba
  MENSALIDADES) vira o saldo inicial do ano seguinte. A planilha é lida
  no navegador e não vai para o repositório.
- Pagamentos: em `/facca/manager/payments` o gerente envia o extrato da
  conta do Nubank em CSV. O nome de quem pagou é o trecho depois do
  primeiro "-" da descrição (como no facca_script). O site lembra qual
  membro corresponde a cada nome e não lança a mesma transação duas vezes
  (pelo Identificador do Nubank).
- Lista de compras: em `/facca/manager/shopping` o gerente cola o pedido
  do mercado (nome, quantidade e valor de cada item). Cada item vira um
  gasto da FACCA ou do MP; os do MP podem somar no estoque de um produto
  ou cadastrar um produto novo, com venda sugerida no dobro do custo.
