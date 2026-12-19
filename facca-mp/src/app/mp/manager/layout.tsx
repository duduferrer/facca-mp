import { ReactNode } from "react";
import ManagerSwitch from "@/components/managerSwitch";

// Todas as telas de gerência mostram as abas MP / FACCA no topo.
const ManagerLayout = ({ children }: { children: ReactNode }) => (
  <>
    <ManagerSwitch />
    {children}
  </>
);

export default ManagerLayout;
