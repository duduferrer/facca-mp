"use server";
import Categories from "@/components/categories";
import productsFiltered from "@/app/utils/db/filterProducts";
import { getCurrentUser } from "@/lib/auth";
import HomeClient from "./homeClient";
import UpdateToast from "@/components/updateToast";
import PauseNotice from "@/components/pauseNotice";
import Shortcuts from "@/components/shortcuts";

export default async function Home() {
  const user = await getCurrentUser();
  const { products, hasMore } = await productsFiltered("all", 1, 30, "", user?.id ?? null);
  return (
    <>
      <HomeClient
        products={products}
        initialHasMore={hasMore}
        categoryName="Produtos"
        category="all"
        top={
          <>
            <Categories />
            <Shortcuts />
          </>
        }
      >
        <PauseNotice />
        <UpdateToast />
      </HomeClient>
    </>
  );
  //TODO adicionar categoria de favoritos
}
