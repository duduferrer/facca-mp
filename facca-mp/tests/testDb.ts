// Proteção: os testes APAGAM os dados do banco. Por isso eles só rodam com
// TEST_DATABASE_URL, e o nome do banco precisa conter "test".
export const getTestDatabaseUrl = () => {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error(
      "Defina TEST_DATABASE_URL com um banco Postgres só para testes " +
        "(ex.: postgresql://postgres:postgres@localhost:5432/facca_test).",
    );
  }
  const dbName = new URL(url).pathname.replace("/", "");
  if (!dbName.toLowerCase().includes("test")) {
    throw new Error(
      `O banco "${dbName}" não parece ser de teste. O nome precisa conter "test", ` +
        "porque os testes apagam os dados.",
    );
  }
  return url;
};
