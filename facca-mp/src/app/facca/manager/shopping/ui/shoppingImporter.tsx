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
import { parseShoppingList, ShoppingItem } from "@/lib/shoppingList";
import PhotoPicker from "@/components/photoPicker";

const selectClass =
  "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";

// Preço de venda sugerido: o mesmo do cadastro de produtos (custo + 100%)
const suggestedSell = (unitCost: number) => Math.round(unitCost * 2 * 100) / 100;
const NEW = "__novo__";

interface Row extends ShoppingItem {
  isMP: boolean;
  product: string; // id do produto, NEW ou ""
  stockQuantity: string;
  updateCost: boolean;
  newName: string;
  newCategory: string;
  newSell: string;
  newImage: string;
}

const ShoppingImporter = () => {
  const [text, setText] = useState("");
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
      parsed.items.map((item, i) => ({
        ...item,
        isMP: !!preview.suggestions[i],
        product: preview.suggestions[i] ?? "",
        stockQuantity: String(item.quantity),
        updateCost: true,
        newName: item.name,
        newCategory: "",
        newSell: String(suggestedSell(item.total / item.quantity)),
        newImage: "",
      })),
    );
  };

  const total = rows?.reduce((sum, r) => sum + r.total, 0) ?? 0;
  const totalMP = rows?.filter((r) => r.isMP).reduce((sum, r) => sum + r.total, 0) ?? 0;

  const handleApply = async () => {
    if (!rows || isLoading) return;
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
      })),
    );
    setLoading(false);
    if (!result.ok) return showError(result.error);
    toast({
      title: `${result.expenses} gasto(s) lançado(s)`,
      description: `${result.products} produto(s) com estoque atualizado, ${result.created} produto(s) novo(s).`,
    });
    setRows(undefined);
    setText("");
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
          </h2>
          <div className="space-y-2">
            {rows.map((row, i) => {
              const units = Number(row.stockQuantity) || 1;
              const unitCost = row.total / units;
              const current = products.find((p) => p.id == row.product);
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
                      <label className="flex items-center gap-2">
                        Unidades no estoque
                        <Input
                          className="h-9 w-20"
                          inputMode="numeric"
                          value={row.stockQuantity}
                          onChange={(e) => update(i, { stockQuantity: e.target.value })}
                        />
                      </label>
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
          <Button onClick={handleApply} disabled={isLoading} className="w-full">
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
                <span className={e.type == "OUTCOME" ? "text-red-600" : ""}>
                  {e.type == "OUTCOME" ? "-" : ""}
                  {BRL.format(e.value)}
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
