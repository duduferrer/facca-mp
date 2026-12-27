"use client";
import { Product } from "@prisma/client";
import Image from "next/image";
import { PlusIcon } from "lucide-react";
import { useContext } from "react";
import { useSession } from "next-auth/react";
import { CartContext } from "@/app/providers/cartProvider";
import { BRL } from "../app/utils/convertAsCurrency";
import Price from "./price";

interface ProductCardProps {
  product: Product;
}

// Card de produto no jeito de vitrine do Mercado Livre: foto grande em fundo
// branco, botão redondo de pôr no carrinho no canto da foto, nome em até duas
// linhas e preço grande. Membro vê o desconto como "X% OFF". Tocar no card
// também põe uma unidade no carrinho, como já era.
const ProductCard = ({ product }: ProductCardProps) => {
  const { increaseQuantity, products } = useContext(CartContext);
  const { data } = useSession();
  const inCart = products.find((p) => p.id == product.id)?.quantity ?? 0;
  const add = () => increaseQuantity({ ...product });

  const price = Number(product.sellPrice);
  const discount = data?.user.member
    ? Number(process.env.NEXT_PUBLIC_DISCOUNT_PERCENTAGE) || 0
    : 0;
  const finalPrice = price - price * discount;

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${product.name}, ${BRL.format(finalPrice)}. Pôr no carrinho`}
      className="flex cursor-pointer flex-col overflow-hidden rounded-lg border bg-card text-card-foreground shadow-sm transition-shadow hover:shadow-md active:scale-[0.99]"
      onClick={add}
      onKeyDown={(e) => {
        if (e.key == "Enter" || e.key == " ") {
          e.preventDefault();
          add();
        }
      }}
    >
      <div className="relative aspect-square overflow-hidden bg-white">
        <Image
          className="absolute inset-0 size-full object-contain p-3"
          src={
            product.imageURL
              ? (product.imageURL as string)
              : (process.env.NEXT_PUBLIC_NO_IMAGE_PRODUCT as string)
          }
          alt=""
          width={240}
          height={240}
        />
        <span
          aria-hidden="true"
          className="absolute bottom-2 right-2 grid size-10 place-items-center rounded-full border border-black/10 bg-white text-[#3A2417] shadow-md"
        >
          <PlusIcon className="size-5" strokeWidth={2.5} />
          {inCart > 0 ? (
            <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-highlight px-1 text-[11px] font-bold leading-none text-highlight-foreground">
              {inCart > 99 ? "99+" : inCart}
            </span>
          ) : (
            <></>
          )}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <p className="line-clamp-2 min-h-[2.5rem] text-sm leading-5">{product.name}</p>
        {discount > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded bg-success px-1 text-[11px] font-bold leading-5 text-white dark:text-[#1A110B]">
              {Math.round(discount * 100)}% OFF
            </span>
            <span className="text-xs text-muted-foreground line-through">
              {BRL.format(price)}
            </span>
          </div>
        ) : (
          <></>
        )}
        <Price value={finalPrice} className="mt-auto text-2xl" />
      </div>
    </div>
  );
};

export default ProductCard;
