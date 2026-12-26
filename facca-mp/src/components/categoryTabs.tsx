"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

type Tab = { name: string; slug: string };

const CategoryTabs = ({ categories }: { categories: Tab[] }) => {
  const pathname = usePathname();
  const tabs = [{ name: "Tudo", href: "/mp" }].concat(
    categories.map((c) => ({ name: c.name, href: `/mp/category/${c.slug}` })),
  );
  return (
    <nav
      aria-label="Categorias"
      className="-mx-3 flex gap-6 overflow-x-auto px-3 text-base [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden"
    >
      {tabs.map((tab) => {
        const active = pathname == tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "shrink-0 border-b-[3px] pb-1.5 pt-1",
              active
                ? "border-highlight font-semibold text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.name}
          </Link>
        );
      })}
    </nav>
  );
};

export default CategoryTabs;
