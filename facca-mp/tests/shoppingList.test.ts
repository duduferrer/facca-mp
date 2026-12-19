import { describe, expect, it } from "vitest";
import {
  bestProductMatch,
  nameSimilarity,
  parseShoppingList,
  slugify,
} from "@/lib/shoppingList";

// Formato da lista do mercado, como no exemplo do pedido
const list = `Kit 2000 Papel Toalha Interfolha Branco Puro

1 unidade

R$ 26,39

1kg Café Cófi Torrado Em Grãos 100% Arábica - Torra Escura

3 unidades

R$ 362,70

Amendoim Sem Pele Grelhaditos St Helena Pacote 60 Un 24g

1 unidade

R$ 1.056,99 e mais algum texto`;

describe("lista de compras", () => {
  it("lê nome, quantidade e total de cada item", () => {
    expect(parseShoppingList(list)).toEqual({
      ok: true,
      items: [
        { name: "Kit 2000 Papel Toalha Interfolha Branco Puro", quantity: 1, total: 26.39 },
        {
          name: "1kg Café Cófi Torrado Em Grãos 100% Arábica - Torra Escura",
          quantity: 3,
          total: 362.7,
        },
        {
          name: "Amendoim Sem Pele Grelhaditos St Helena Pacote 60 Un 24g",
          quantity: 1,
          total: 1056.99,
        },
      ],
    });
  });

  it("item sem quantidade conta como 1", () => {
    expect(parseShoppingList("Bala\nR$ 5,00")).toEqual({
      ok: true,
      items: [{ name: "Bala", quantity: 1, total: 5 }],
    });
  });

  it("recusa texto sem itens", () => {
    expect(parseShoppingList("oi\ntudo bem")).toMatchObject({ ok: false });
    expect(parseShoppingList("")).toMatchObject({ ok: false });
  });

  it("acha o produto do site parecido com o item", () => {
    const products = [
      { id: "1", name: "Ouro Branco" },
      { id: "2", name: "Café" },
      { id: "3", name: "Chá de camomila" },
    ];
    expect(
      bestProductMatch(products, "Bombom Ouro Branco Lacta Pacote De 1 Kg")?.id,
    ).toBe("1");
    expect(bestProductMatch(products, "Chá Camomila Infusão 10 Sachês")?.id).toBe("3");
    expect(bestProductMatch(products, "Papel Toalha")).toBeNull();
    expect(nameSimilarity("", "x")).toBe(0);
  });

  it("monta o endereço do produto", () => {
    expect(slugify("Chá Leão Fases: Xô TPM!")).toBe("cha-leao-fases-xo-tpm");
  });
});
