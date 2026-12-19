import { describe, expect, it } from "vitest";
import { googleImagesUrl, isImageLink } from "@/lib/imageSearch";

describe("foto do produto", () => {
  it("monta a busca do Google Imagens com o nome", () => {
    expect(googleImagesUrl(" Café Cófi 1kg ")).toBe(
      "https://www.google.com/search?tbm=isch&q=Caf%C3%A9%20C%C3%B3fi%201kg",
    );
  });

  it("aceita só links https", () => {
    expect(isImageLink("https://exemplo.com/foto.jpg")).toBe(true);
    expect(isImageLink("http://exemplo.com/foto.jpg")).toBe(false);
    expect(isImageLink("javascript:alert(1)")).toBe(false);
    expect(isImageLink("https://a.com/x y.jpg")).toBe(false);
    expect(isImageLink("https://a.com/" + "x".repeat(1000))).toBe(false);
  });
});
