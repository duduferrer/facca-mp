import Link from "next/link";
import { Card } from "@/components/ui/card";
import NotifyAllButton from "@/components/notifyAllButton";
import CustomPushCard from "@/components/customPushCard";
import { managerLinks } from "./managerLinks";

const ManagerHome = () => {
  return (
    <div className="mt-4 mx-2 lg:mx-auto lg:max-w-3xl">
      <h1 className="font-bold text-lg text-center mb-4">GERÊNCIA</h1>
      <div className="mb-3">
        <NotifyAllButton kind="MP" />
      </div>
      <div className="mb-3">
        <CustomPushCard />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {managerLinks.map((link) => (
          <Link key={link.href} href={link.href}>
            <Card className="p-4 h-full hover:bg-secondary transition-colors">
              <div className="flex items-center gap-2 font-semibold">
                <link.icon className="size-5" /> {link.label}
              </div>
              <p className="text-sm text-muted-foreground mt-1">
                {link.description}
              </p>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
};

export default ManagerHome;
