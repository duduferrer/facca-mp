import { redirect } from "next/navigation";
import { getBetaUser } from "@/lib/beta";
import { notFound } from "next/navigation";
import PixView from "./pixView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pix" };

const PixPage = async ({ params }: { params: Promise<{ kind: string }> }) => {
  const { kind } = await params;
  if (kind != "facca" && kind != "mp") notFound();
  if (!(await getBetaUser())) redirect("/mp");
  return (
    <div className="mx-auto max-w-md space-y-4 px-4 pt-4 pb-8">
      <h1 className="text-2xl font-bold">
        Pagar {kind == "facca" ? "FACCA" : "Marketplace"}
      </h1>
      <PixView kind={kind == "facca" ? "FACCA" : "MP"} />
    </div>
  );
};

export default PixPage;
