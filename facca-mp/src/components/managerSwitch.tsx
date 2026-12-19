"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LandmarkIcon, StoreIcon } from "lucide-react";

// Abas no topo das telas de gerência para trocar entre MP e FACCA.
const tabs = [
  { href: "/mp/manager", label: "Gerência MP", icon: StoreIcon },
  { href: "/facca/manager", label: "Gerência FACCA", icon: LandmarkIcon },
];

const ManagerSwitch = () => {
  const pathname = usePathname();
  return (
    <nav className="mx-2 mt-4 flex gap-1 rounded-lg bg-secondary p-1 text-sm lg:mx-auto lg:max-w-3xl">
      {tabs.map((tab) => {
        const active = pathname.startsWith(tab.href);
        const isHome = pathname == tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={`flex flex-1 items-center justify-center gap-2 rounded-md px-3 py-2 font-medium transition-colors ${
              active ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <tab.icon className="size-4" />
            {tab.label}
            {active && !isHome ? <span className="text-xs text-muted-foreground">(início)</span> : <></>}
          </Link>
        );
      })}
    </nav>
  );
};

export default ManagerSwitch;
