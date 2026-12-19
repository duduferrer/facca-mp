import { execSync } from "child_process";
import { getTestDatabaseUrl } from "./testDb";

// Cria as tabelas no banco de teste aplicando as migrações do Prisma
export default function setup() {
  const url = getTestDatabaseUrl();
  execSync("npx prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: url },
    stdio: "inherit",
  });
}
