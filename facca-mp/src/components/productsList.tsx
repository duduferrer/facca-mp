import ProductCard from "./productCard";
import { Product } from "@prisma/client";

interface ProductsListProps {
  products: Product[];
}

// Grade de cards: 2 colunas no celular, mais colunas em telas maiores.
const Products = ({ products }: ProductsListProps) => {
  return (
    <div className="grid w-full grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
      {products.map((product) => (
        <ProductCard key={product.id} product={product}></ProductCard>
      ))}
    </div>
  );
};

export default Products;
