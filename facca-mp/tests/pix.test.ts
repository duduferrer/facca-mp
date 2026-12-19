import { afterEach, describe, expect, it } from "vitest";
import {
  generatePixFacca,
  generatePixMP,
  generatePixUrl,
} from "@/app/utils/pixGenerator";

// Lê os campos de um BR Code (formato id + tamanho + valor)
const fields = (payload: string) => {
  const out: Record<string, string> = {};
  let i = 0;
  while (i < payload.length) {
    const id = payload.slice(i, i + 2);
    const len = Number(payload.slice(i + 2, i + 4));
    out[id] = payload.slice(i + 4, i + 4 + len);
    i += 4 + len;
  }
  return out;
};

const env = { ...process.env };
const setEnv = (vars: Record<string, string | undefined>) => {
  for (const [k, v] of Object.entries(vars)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
};
afterEach(() => {
  process.env = { ...env };
});

describe("pix", () => {
  it("gera um Pix estático completo com o CRC certo", () => {
    // CRC conferido à parte com CRC-16/CCITT-FALSE (o que o BR Code usa)
    const pix = generatePixUrl({
      key: "123e4567-e12b-12d1-a456-426655440000",
      name: "Fulano de Tal",
      city: "BRASILIA",
      amountAbs: undefined,
      transactionId: "***",
    });
    expect(pix).toBe(
      "00020126580014BR.GOV.BCB.PIX0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304F01B",
    );
    const f = fields(pix);
    expect(f["26"]).toBe(
      "0014BR.GOV.BCB.PIX0136123e4567-e12b-12d1-a456-426655440000",
    );
    expect(f["54"]).toBeUndefined();
    expect(f["62"]).toBe("0503***");
    expect(f["63"]).toMatch(/^[0-9A-F]{4}$/);
  });

  it("Pix do marketplace usa a chave do MP, o valor e o id do usuário", () => {
    setEnv({
      NEXT_PUBLIC_PIX_KEY: "mp@exemplo.com",
      NEXT_PUBLIC_PIX_NAME: "LOJA MP",
      NEXT_PUBLIC_PIX_CITY: "BELO HORIZONTE",
    });
    const f = fields(generatePixMP("-12.5", "user123"));
    expect(f["26"]).toContain("mp@exemplo.com");
    expect(f["54"]).toBe("12.50");
    expect(f["59"]).toBe("LOJA MP");
    expect(f["62"]).toBe("0507user123");
  });

  it("sem débito no marketplace, não gera Pix", () => {
    setEnv({
      NEXT_PUBLIC_PIX_KEY: "mp@exemplo.com",
      NEXT_PUBLIC_PIX_NAME: "LOJA MP",
      NEXT_PUBLIC_PIX_CITY: "BELO HORIZONTE",
    });
    expect(generatePixMP("0", "user123")).toMatch(/Não existem débitos/);
  });

  it("Pix da FACCA usa a chave da FACCA, sem valor fixo", () => {
    setEnv({
      NEXT_PUBLIC_PIX_KEY: "mp@exemplo.com",
      NEXT_PUBLIC_PIX_NAME: "LOJA MP",
      NEXT_PUBLIC_PIX_CITY: "BELO HORIZONTE",
      NEXT_PUBLIC_FACCA_PIX_KEY: "facca@exemplo.com",
      NEXT_PUBLIC_FACCA_PIX_NAME: undefined,
      NEXT_PUBLIC_FACCA_PIX_CITY: "LAGOA SANTA",
    });
    const pix = generatePixFacca();
    expect(pix).not.toBeNull();
    const f = fields(pix!);
    expect(f["26"]).toContain("facca@exemplo.com");
    expect(f["26"]).not.toContain("mp@exemplo.com");
    expect(f["54"]).toBeUndefined();
    expect(f["59"]).toBe("LOJA MP"); // sem nome da FACCA, usa o do MP
    expect(f["60"]).toBe("LAGOA SANTA");
  });

  it("sem a chave da FACCA configurada, não gera Pix", () => {
    setEnv({ NEXT_PUBLIC_FACCA_PIX_KEY: undefined });
    expect(generatePixFacca()).toBeNull();
  });
});
