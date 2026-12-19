import getUsers from "@/app/utils/db/getUsers";
import UsersManagerTable from "./ui/usersManagerTable";
import BetaManager from "./ui/betaManager";
export const dynamic = "force-dynamic";
const ManageUsersPage = async () => {
  const users = await getUsers();
  return (
    <>
      {users ? <BetaManager users={users.map((u) => ({ id: u.id, name: u.name }))} /> : <></>}
      <UsersManagerTable users={users} />
    </>
  );
};

export default ManageUsersPage;
