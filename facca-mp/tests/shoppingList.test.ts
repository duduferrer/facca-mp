import { describe, expect, it } from "vitest";
import {
  bestProductMatch,
  nameSimilarity,
  parseDiscount,
  parseShoppingList,
  slugify,
  unitsFromName,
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

describe("unidades pelo título do anúncio", () => {
  it("acha quantas unidades vêm em cada item", () => {
    expect(unitsFromName("Amendoim Sem Pele Grelhaditos St Helena Pacote 60 Un 24g")).toBe(60);
    expect(unitsFromName("Refrigerante Coca-Cola Lata 350ml - Pack com 12")).toBe(12);
    expect(unitsFromName("Kit 6 Latas Guaraná Antarctica 350ml")).toBe(6);
    expect(unitsFromName("Água Mineral 12x500ml")).toBe(12);
    expect(unitsFromName("Chocolate Bis Caixa c/ 20 unidades")).toBe(20);
    expect(unitsFromName("Fardo 6 Garrafas Água 1,5L")).toBe(6);
  });

  it("não confunde peso, volume ou item único com unidades", () => {
    expect(unitsFromName("1kg Café Torrado Em Grãos 100% Arábica")).toBeNull();
    expect(unitsFromName("Bombom Ouro Branco 1 Kg")).toBeNull();
    expect(unitsFromName("Energético Monster 473ml")).toBeNull();
    expect(unitsFromName("Kit 1 Unidade Papel")).toBeNull();
  });
});

describe("desconto da compra", () => {
  it("lê o valor digitado", () => {
    expect(parseDiscount("", 50)).toEqual({ ok: true, value: 0 });
    expect(parseDiscount("5", 50)).toEqual({ ok: true, value: 5 });
    expect(parseDiscount("5,50", 50)).toEqual({ ok: true, value: 5.5 });
    expect(parseDiscount("R$ 1.234,56", 2000)).toEqual({ ok: true, value: 1234.56 });
    expect(parseDiscount("2.5", 50)).toEqual({ ok: true, value: 2.5 });
  });

  it("recusa texto, negativo e valor acima do total", () => {
    expect(parseDiscount("abc", 50).ok).toBe(false);
    expect(parseDiscount("-5", 50).ok).toBe(false);
    expect(parseDiscount("50,01", 50).ok).toBe(false);
    expect(parseDiscount("50", 50)).toEqual({ ok: true, value: 50 });
  });
});
