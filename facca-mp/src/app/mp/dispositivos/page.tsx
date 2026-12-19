import MyDevices from "./myDevices";

export const metadata = { title: "Meus dispositivos" };

const DevicesPage = () => (
  <div className="mx-auto max-w-xl space-y-4 px-4 pt-4 pb-8">
    <h1 className="text-2xl font-bold">Meus dispositivos (Wi-Fi)</h1>
    <MyDevices />
  </div>
);

export default DevicesPage;
