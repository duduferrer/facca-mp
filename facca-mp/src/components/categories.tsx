import { db } from "@/lib/prisma";
import CategoryTabs from "./categoryTabs";

// Abas de categoria no alto da loja ("Tudo", "Bebidas"...), como no Mercado Livre.
const Categories = async () => {
  const categories = await db.category.findMany({});
  return (
    <CategoryTabs categories={categories.map(({ name, slug }) => ({ name, slug }))} />
  );
};

export default Categories;
