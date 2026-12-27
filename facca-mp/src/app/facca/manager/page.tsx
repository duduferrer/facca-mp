import Link from "next/link";
import {
  CalendarOffIcon,
  CoinsIcon,
  FileSpreadsheetIcon,
  FileUpIcon,
  ReceiptIcon,
  PauseCircleIcon,
  DiffIcon,
  ShoppingCartIcon,
  UsersIcon,
  UserCheckIcon,
  TableIcon,
  WalletIcon,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import NotifyAllButton from "@/components/notifyAllButton";
import CustomPushCard from "@/components/customPushCard";

const links = [
  {
    href: "/facca/manager/resumo",
    label: "Resumo do ano",
    description: "Mensalidade, pagamento e afastamento de cada mês, saldo e extras por pessoa",
    icon: TableIcon,
  },
  {
    href: "/facca/manager/caixa",
    label: "Caixa da FACCA",
    description: "Gastos, entradas extras e check de reembolso de quem pagou",
    icon: WalletIcon,
  },
  {
    href: "/facca/manager/links",
    label: "Ligação de contas",
    description: "Aprovar quem pediu para ligar a conta a um nome da FACCA",
    icon: UserCheckIcon,
  },
  {
    href: "/facca/manager/refunds",
    label: "Reembolsos",
    description: "Aprovar os pedidos de reembolso (MP e FACCA)",
    icon: ReceiptIcon,
  },
  {
    href: "/facca/manager/payments",
    label: "Pagamentos",
    description: "Importar o extrato do Nubank e lançar pagamentos",
    icon: FileUpIcon,
  },
  {
    href: "/facca/manager/shopping",
    label: "Lista de compras",
    description: "Colar o pedido do mercado e lançar os gastos e o estoque",
    icon: ShoppingCartIcon,
  },
  {
    href: "/facca/manager/extras",
    label: "Extras",
    description: "Créditos e débitos extras por pessoa",
    icon: DiffIcon,
  },
  {
    href: "/facca/manager/pauses",
    label: "Afastamento longo",
    description: "Deixar um membro fora da FACCA até ele voltar",
    icon: PauseCircleIcon,
  },
  {
    href: "/facca/manager/members",
    label: "Membros",
    description: "Cadastrar membros, período e conta do site de cada um",
    icon: UsersIcon,
  },
  {
    href: "/facca/manager/absences",
    label: "Afastamentos",
    description: "Aprovar os afastamentos, lançar novos ou colar os da escala",
    icon: CalendarOffIcon,
  },
  {
    href: "/facca/manager/fees",
    label: "Valor da mensalidade",
    description: "Valor da mensalidade de cada mês do ano",
    icon: CoinsIcon,
  },
  {
    href: "/facca/manager/opening",
    label: "Saldo inicial do ano",
    description: "Traz o saldo final da planilha do ano anterior",
    icon: FileSpreadsheetIcon,
  },
];

const FaccaManagerHome = () => (
  <div className="mx-2 mt-4 lg:mx-auto lg:max-w-3xl">
    <h1 className="mb-4 text-center text-lg font-bold">GERÊNCIA DA FACCA</h1>
    <div className="mb-3">
      <NotifyAllButton kind="FACCA" />
    </div>
    <div className="mb-3">
      <CustomPushCard />
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
      {links.map((link) => (
        <Link key={link.href} href={link.href}>
          <Card className="h-full p-4 transition-colors hover:bg-secondary">
            <div className="flex items-center gap-2 font-semibold">
              <link.icon className="size-5" /> {link.label}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {link.description}
            </p>
          </Card>
        </Link>
      ))}
    </div>
  </div>
);

export default FaccaManagerHome;
