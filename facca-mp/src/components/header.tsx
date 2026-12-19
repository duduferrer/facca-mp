"use client";
import { MenuIcon, ShoppingBasketIcon } from "lucide-react";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Sheet, SheetTrigger } from "./ui/sheet";
import MenuContent from "./menuContent";
import Link from "next/link";
import Cart from "./cart";
import { useContext, useEffect, useState } from "react";
import { CartContext } from "@/app/providers/cartProvider";
import { FaccaLogo } from "./faccaLogo";

const Header = () => {
  const [productQty, setProductQty] = useState(0)
  const { products, setProducts } = useContext(CartContext);

  useEffect(()=>{
    const totalProd = products.reduce((acc, prod)=>acc+prod.quantity,0)
    setProductQty(totalProd)
  },[products])

  return (
      <Card className="flex justify-between p-5 items-center h-20 fixed top-0 z-50 w-full">
        <Sheet>
          <SheetTrigger asChild>
            <Button size={"icon"} className="rounded" variant={"ghost"} aria-label="Abrir menu">
              <MenuIcon />
            </Button>
          </SheetTrigger>
          <MenuContent />
        </Sheet>
        <Link href={"/mp"} aria-label="FACCA, página inicial">
          <FaccaLogo />
        </Link>
        <Sheet>
          <SheetTrigger asChild>
            <Button size={"icon"} className="rounded" variant={"ghost"} aria-label="Carrinho">
            <div className="">
                {(()=>{
                  if(productQty>0 && productQty<10){
                    return  <p className="bg-highlight text-highlight-foreground font-bold rounded-full justify-center w-4 text-xs absolute right-5 top-11">{productQty.toString()}</p>
                  }else if(productQty>=10){
                    return  <p className="bg-highlight text-highlight-foreground font-bold rounded-full justify-center w-5 text-xs absolute right-5 top-11">9+</p>
                  }else{
                    return  <p className="bg-highlight text-highlight-foreground font-bold rounded-full justify-center w-4 text-xs absolute right-5 top-11"></p>
                  }}
                )()}
              <ShoppingBasketIcon className="w-7"/> 
            </div>

            </Button>
          </SheetTrigger>
          <Cart />
        </Sheet>
      </Card>
  );
};

export default Header;
