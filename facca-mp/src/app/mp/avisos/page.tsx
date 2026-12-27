import { redirect } from "next/navigation";
import { getBetaUser } from "@/lib/beta";
import NoticesList from "./noticesList";

export const metadata = { title: "Avisos" };

export const dynamic = "force-dynamic";

const NoticesPage = async () => {
  if (!(await getBetaUser())) redirect("/mp");
  return (
    <div className="mx-auto max-w-xl space-y-4 px-4 pb-8 pt-4">
      <h1 className="text-2xl font-bold">Avisos</h1>
      <NoticesList />
    </div>
  );
};

export default NoticesPage;
