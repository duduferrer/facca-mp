import AuditLogView from "./auditLogView";

export const metadata = { title: "Registro" };

const LogPage = () => (
  <div className="mx-2 mt-4 lg:mx-auto lg:max-w-5xl">
    <h1 className="mb-4 text-center text-lg font-bold">REGISTRO</h1>
    <AuditLogView />
  </div>
);

export default LogPage;
