import { redirect } from "next/navigation";
import { getBetaUser } from "@/lib/beta";
import MyDevices from "./myDevices";

export const metadata = { title: "Meus dispositivos" };

export const dynamic = "force-dynamic";

const DevicesPage = async () => {
  if (!(await getBetaUser())) redirect("/mp");
  return (
    <div className="mx-auto max-w-xl space-y-4 px-4 pt-4 pb-8">
      <h1 className="text-2xl font-bold">Meus dispositivos (Wi-Fi)</h1>
      <MyDevices />
    </div>
  );
};

export default DevicesPage;
