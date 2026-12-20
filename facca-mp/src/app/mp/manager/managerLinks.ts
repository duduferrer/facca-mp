import {
  ArrowRightLeftIcon,
  ClipboardListIcon,
  ListChecksIcon,
  CircleDollarSignIcon,
  FileUpIcon,
  HandCoinsIcon,
  PackageIcon,
  ReceiptIcon,
  ScrollTextIcon,
  ReceiptTextIcon,
  UsersIcon,
  WifiIcon,
} from "lucide-react";

// Atalhos do menu de gerente, usados no menu lateral e na página /manager
export const managerLinks = [
  {
    href: "/facca/manager/refunds",
    label: "Reembolsos",
    description: "Aprovar os pedidos de reembolso (MP e FACCA)",
    icon: ReceiptIcon,
  },
  {
    href: "/mp/manager/debts",
    label: "Quem deve",
    description: "Lista de quem está com saldo negativo",
    icon: HandCoinsIcon,
  },
  {
    href: "/mp/manager/import",
    label: "Importar extrato",
    description: "Lança os pagamentos do extrato no saldo de cada um",
    icon: FileUpIcon,
  },
  {
    href: "/mp/manager/pay-list",
    label: "Pagar para alguém",
    description: "Itens pendentes de quem está pagando para outra pessoa (MP e FACCA)",
    icon: ListChecksIcon,
  },
  {
    href: "/mp/manager/statements",
    label: "Extrato de usuário",
    description: "Últimos créditos e débitos de saldo de um usuário",
    icon: ScrollTextIcon,
  },
  {
    href: "/mp/manager/balance",
    label: "Saldo",
    description: "Adicionar ou remover saldo de usuários e do FACCA",
    icon: CircleDollarSignIcon,
  },
  {
    href: "/mp/manager/purchases",
    label: "Compras",
    description: "Ver e apagar compras de um usuário",
    icon: ReceiptTextIcon,
  },
  {
    href: "/mp/manager/products",
    label: "Produtos",
    description: "Cadastrar e editar produtos e estoque",
    icon: PackageIcon,
  },
  {
    href: "/mp/manager/users",
    label: "Usuários",
    description: "Editar nome, foto, tipo e se é membro",
    icon: UsersIcon,
  },
  {
    href: "/mp/manager/macs",
    label: "Endereços MAC",
    description: "Dispositivos liberados no Wi-Fi e o mac.txt dos roteadores",
    icon: WifiIcon,
  },
  {
    href: "/mp/manager/merge",
    label: "Juntar contas",
    description: "Junta contas Google da mesma pessoa numa conta base",
    icon: ArrowRightLeftIcon,
  },
  {
    href: "/mp/manager/log",
    label: "Registro",
    description: "Tudo o que mudou no site: quem fez, em quem, quando e erros",
    icon: ClipboardListIcon,
  },
];
