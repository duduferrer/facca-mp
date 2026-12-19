import { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getBetaUser } from "@/lib/beta";

// A área /facca ainda está em beta: só gerentes e beta testers entram.
export const dynamic = "force-dynamic";

const FaccaLayout = async ({ children }: { children: ReactNode }) => {
  if (!(await getBetaUser())) redirect("/mp");
  return <>{children}</>;
};

export default FaccaLayout;
