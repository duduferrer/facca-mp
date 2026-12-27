"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { BRL } from "@/app/utils/convertAsCurrency";
import {
  applyShoppingList,
  FaccaExpense,
  getFaccaExpenses,
  previewShoppingList,
  ShoppingProduct,
} from "@/app/utils/db/facca/shopping";
import {
  parseDiscount,
  parseShoppingList,
  ShoppingItem,
  unitsFromName,
} from "@/lib/shoppingList";
import PhotoPicker from "@/components/photoPicker";

const selectClass =
  "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";

// Preço de venda sugerido: o mesmo do cadastro de produtos (custo + 100%)
const suggestedSell = (unitCost: number) => Math.round(unitCost * 2 * 100) / 100;
const NEW = "__novo__";

interface Row extends ShoppingItem {
  isMP: boolean;
  product: string; // id do produto, NEW ou ""
  perItem: string; // unidades em cada item (tirado do título)
  stockQuantity: string;
  updateCost: boolean;
  updatePrice: boolean | null; // null: decide pela diferença
  newPrice: string | null; // null: o dobro do custo
  newName: string;
  newCategory: string;
  newSell: string;
  newImage: string;
}

const ShoppingImporter = () => {
  const [text, setText] = useState("");
  const [discountText, setDiscountText] = useState("");
  const [rows, setRows] = useState<Row[]>();
  const [products, setProducts] = useState<ShoppingProduct[]>([]);
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [expenses, setExpenses] = useState<FaccaExpense[]>();
  const [isLoading, setLoading] = useState(false);

  const loadExpenses = () => getFaccaExpenses().then(setExpenses);
  useEffect(() => {
    loadExpenses();
  }, []);

  const showError = (description: string) =>
    toast({ variant: "destructive", title: "Erro", description });

  const update = (i: number, change: Partial<Row>) =>
    setRows(rows?.map((row, j) => (j == i ? { ...row, ...change } : row)));

  const handleRead = async () => {
    const parsed = parseShoppingList(text);
    if (!parsed.ok) return showError(parsed.error);
    setLoading(true);
    const preview = await previewShoppingList(parsed.items);
    setLoading(false);
    if (!preview) return showError("Sem permissão.");
    setProducts(preview.products);
    setCategories(preview.categories);
    setRows(
      parsed.items.map((item, i) => {
        const perItem = unitsFromName(item.name) ?? 1;
        const units = Math.round(item.quantity * perItem) || 1;
        return {
          ...item,
          isMP: !!preview.suggestions[i],
          product: preview.suggestions[i] ?? "",
          perItem: String(perItem),
          stockQuantity: String(units),
          updateCost: true,
          updatePrice: null,
          newPrice: null,
          newName: item.name,
          newCategory: "",
          newSell: String(suggestedSell(item.total / units)),
          newImage: "",
        };
      }),
    );
  };

  // Preço de venda: o dobro do custo por unidade, ou o que o gerente digitou.
  // Vem marcado quando o preço atual está abaixo do dobro do custo.
  const priceFor = (r: Row) => {
    const unitCost = r.total / (Number(r.stockQuantity) || 1);
    const suggested = suggestedSell(unitCost);
    const current = products.find((p) => p.id == r.product);
    const value = r.newPrice === null ? suggested : Number(r.newPrice.replace(",", "."));
    const below = !!current && current.sellPrice < suggested;
    return { unitCost, suggested, value, on: r.updatePrice ?? below, below };
  };

  const total = rows?.reduce((sum, r) => sum + r.total, 0) ?? 0;
  const totalMP = rows?.filter((r) => r.isMP).reduce((sum, r) => sum + r.total, 0) ?? 0;
  // Desconto da compra: muda só o total, não o valor dos itens
  const discount = parseDiscount(discountText, total);
  const discountValue = discount.ok ? discount.value : 0;

  const handleApply = async () => {
    if (!rows || isLoading) return;
    if (!discount.ok) return showError(discount.error);
    setLoading(true);
    const result = await applyShoppingList(
      rows.map((r) => ({
        name: r.name,
        total: r.total,
        quantity: r.quantity,
        isMP: r.isMP,
        productId: r.isMP && r.product && r.product != NEW ? r.product : undefined,
        newProduct:
          r.isMP && r.product == NEW
            ? {
                name: r.newName,
                categoryId: r.newCategory,
                sellPrice: Number(r.newSell.replace(",", ".")),
                imageURL: r.newImage || undefined,
              }
            : undefined,
        stockQuantity: Number(r.stockQuantity),
        updateCost: r.updateCost,
        newSellPrice:
          r.isMP && r.product && r.product != NEW && priceFor(r).on
            ? priceFor(r).value
            : undefined,
      })),
      discountValue,
    );
    setLoading(false);
    if (!result.ok) return showError(result.error);
    toast({
      title: `${result.expenses} gasto(s) lançado(s)`,
      description:
        `${result.products} produto(s) com estoque atualizado, ${result.created} produto(s) novo(s).` +
        (result.discount ? ` Desconto de ${BRL.format(result.discount)} lançado.` : ""),
    });
    setRows(undefined);
    setText("");
    setDiscountText("");
    loadExpenses();
  };

  return (
    <div className="space-y-4 pb-8">
      <Card className="space-y-2 p-4 text-sm">
        <p>
          Cole a lista do pedido: nome, quantidade e valor de cada item. Depois
          marque o que é do MP; o resto entra como gasto da FACCA. Itens do MP
          somam no estoque do produto, e os que ainda não existem podem ser
          cadastrados aqui.
        </p>
        <textarea
          className="min-h-40 w-full rounded-md border border-input bg-background p-2"
          placeholder={"Kit Papel Toalha\n1 unidade\nR$ 26,39"}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <Button onClick={handleRead} disabled={!text.trim() || isLoading}>
          Ler lista
        </Button>
      </Card>

      {rows ? (
        <Card className="space-y-3 p-4">
          <h2 className="font-semibold">
            {rows.length} itens · {BRL.format(total)} (MP {BRL.format(totalMP)}, FACCA{" "}
            {BRL.format(total - totalMP)})
            {discountValue ? ` · com desconto ${BRL.format(total - discountValue)}` : ""}
          </h2>
          <div className="space-y-2">
            {rows.map((row, i) => {
              const units = Number(row.stockQuantity) || 1;
              const unitCost = row.total / units;
              const current = products.find((p) => p.id == row.product);
              const price = priceFor(row);
              return (
                <div key={i} className="space-y-2 rounded-md border p-2 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{row.name}</span>
                    <span>
                      {row.quantity}x · {BRL.format(row.total)}
                    </span>
                  </div>
                  <div className="flex gap-4">
                    <label className="flex items-center gap-1">
                      <input
                        type="radio"
                        checked={!row.isMP}
                        onChange={() => update(i, { isMP: false })}
                      />
                      FACCA
                    </label>
                    <label className="flex items-center gap-1">
                      <input
                        type="radio"
                        checked={row.isMP}
                        onChange={() => update(i, { isMP: true })}
                      />
                      MP
                    </label>
                  </div>
                  {row.isMP ? (
                    <div className="grid gap-2 md:grid-cols-[2fr_1fr]">
                      <select
                        className={selectClass}
                        value={row.product}
                        onChange={(e) => update(i, { product: e.target.value })}
                      >
                        <option value="">Só gasto, sem mexer no estoque</option>
                        <option value={NEW}>+ Cadastrar produto novo</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} (estoque {p.stock})
                          </option>
                        ))}
                      </select>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="flex items-center gap-2">
                          Unidades por item
                          <Input
                            className="h-9 w-16"
                            inputMode="numeric"
                            value={row.perItem}
                            onChange={(e) =>
                              update(i, {
                                perItem: e.target.value,
                                stockQuantity: String(
                                  Math.round(row.quantity * (Number(e.target.value) || 1)),
                                ),
                              })
                            }
                          />
                        </label>
                        <label className="flex items-center gap-2">
                          No estoque
                          <Input
                            className="h-9 w-20"
                            inputMode="numeric"
                            value={row.stockQuantity}
                            onChange={(e) => update(i, { stockQuantity: e.target.value })}
                          />
                        </label>
                      </div>
                      <p className="text-xs text-muted-foreground md:col-span-2">
                        {BRL.format(row.total)} ÷ {units} unidades = {BRL.format(unitCost)} por
                        unidade
                        {unitsFromName(row.name) ? "" : " (o título não diz quantas unidades vêm)"}
                      </p>
                      {current ? (
                        <label className="flex items-center gap-2 text-xs md:col-span-2">
                          <input
                            type="checkbox"
                            checked={row.updateCost}
                            onChange={(e) => update(i, { updateCost: e.target.checked })}
                          />
                          Atualizar o custo de {BRL.format(current.buyPrice)} para{" "}
                          {BRL.format(unitCost)} por unidade
                        </label>
                      ) : (
                        <></>
                      )}
                      {current ? (
                        <div className="flex flex-wrap items-center gap-2 text-xs md:col-span-2">
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={price.on}
                              onChange={(e) => update(i, { updatePrice: e.target.checked })}
                            />
                            Atualizar o preço de venda de {BRL.format(current.sellPrice)} para
                          </label>
                          <Input
                            className="h-8 w-24"
                            inputMode="decimal"
                            value={row.newPrice ?? price.suggested.toFixed(2)}
                            onChange={(e) =>
                              update(i, { newPrice: e.target.value, updatePrice: true })
                            }
                          />
                          <span className={price.below ? "text-red-600" : "text-muted-foreground"}>
                            {price.below
                              ? `o preço atual está abaixo do dobro do custo (${BRL.format(price.suggested)})`
                              : `o dobro do custo é ${BRL.format(price.suggested)}`}
                          </span>
                        </div>
                      ) : (
                        <></>
                      )}
                      {row.product == NEW ? (
                        <div className="grid gap-2 md:col-span-2 md:grid-cols-3">
                          <Input
                            value={row.newName}
                            onChange={(e) => update(i, { newName: e.target.value })}
                            placeholder="Nome no site"
                          />
                          <select
                            className={selectClass}
                            value={row.newCategory}
                            onChange={(e) => update(i, { newCategory: e.target.value })}
                          >
                            <option value="">Categoria</option>
                            {categories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                          <label className="flex items-center gap-2">
                            Venda
                            <Input
                              className="h-9"
                              inputMode="decimal"
                              value={row.newSell}
                              onChange={(e) => update(i, { newSell: e.target.value })}
                            />
                          </label>
                          <div className="md:col-span-3">
                            <PhotoPicker
                              query={row.newName}
                              value={row.newImage}
                              onChange={(url) => update(i, { newImage: url })}
                            />
                          </div>
                          <p className="text-xs text-muted-foreground md:col-span-3">
                            Custo {BRL.format(unitCost)} por unidade. Venda sugerida{" "}
                            {BRL.format(suggestedSell(unitCost))} (o dobro do custo).
                          </p>
                        </div>
                      ) : (
                        <></>
                      )}
                    </div>
                  ) : (
                    <></>
                  )}
                </div>
              );
            })}
          </div>
          <div className="space-y-1 rounded-md border p-2 text-sm">
            <label className="flex flex-wrap items-center gap-2">
              Desconto da compra (R$)
              <Input
                className="h-9 w-28"
                inputMode="decimal"
                placeholder="0,00"
                value={discountText}
                onChange={(e) => setDiscountText(e.target.value)}
              />
            </label>
            {discount.ok ? (
              <p className="text-xs text-muted-foreground">
                {discountValue
                  ? `Total da compra: ${BRL.format(total)} − ${BRL.format(discountValue)} = ${BRL.format(total - discountValue)}. O valor dos itens não muda.`
                  : "Opcional. Diminui só o total da compra, o valor dos itens não muda."}
              </p>
            ) : (
              <p className="text-xs text-red-600">{discount.error}</p>
            )}
          </div>
          <Button
            onClick={handleApply}
            disabled={isLoading || !discount.ok}
            className="w-full"
          >
            Lançar {rows.length} gasto(s)
          </Button>
        </Card>
      ) : (
        <></>
      )}

      <Card className="p-4">
        <h2 className="mb-2 font-semibold">Últimos lançamentos de caixa</h2>
        {expenses === undefined ? (
          <p className="text-sm">Carregando…</p>
        ) : expenses.length ? (
          <ul className="divide-y text-sm">
            {expenses.map((e) => (
              <li key={e.id} className="flex justify-between gap-2 py-1">
                <span>
                  {e.date.split("-").reverse().join("/")} · {e.isMP ? "MP" : "FACCA"} ·{" "}
                  {e.observation ?? (e.type == "INCOME" ? "Entrada" : "Gasto")}
                </span>
                <span
                  className={
                    e.type == "OUTCOME" && e.value > 0 ? "text-red-600" : "text-green-600"
                  }
                >
                  {e.type == "OUTCOME" && e.value > 0 ? "-" : ""}
                  {e.type == "OUTCOME" && e.value < 0 ? "+" : ""}
                  {BRL.format(Math.abs(e.value))}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-secondary-foreground">Nenhum lançamento.</p>
        )}
      </Card>
    </div>
  );
};

export default ShoppingImporter;
