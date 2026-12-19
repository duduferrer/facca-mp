"use client";
import { useState } from "react";
import { ClipboardPasteIcon, ImageIcon, SearchIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { checkImage, openImageSearch } from "@/lib/imageSearch";

/**
 * Escolha da foto de um produto: busca no Google Imagens (janelinha ao
 * lado), cola o endereço da imagem e mostra a prévia.
 */
const PhotoPicker = ({
  query,
  value,
  onChange,
}: {
  query: string;
  value: string;
  onChange: (url: string) => void;
}) => {
  const [text, setText] = useState(value);
  const [invalid, setInvalid] = useState(false);

  const apply = async (url: string) => {
    setText(url);
    if (!url.trim()) {
      setInvalid(false);
      onChange("");
      return;
    }
    const ok = await checkImage(url);
    setInvalid(!ok);
    onChange(ok ? url.trim() : "");
  };

  const handlePaste = async () => {
    try {
      await apply(await navigator.clipboard.readText());
    } catch {
      setInvalid(true);
    }
  };

  return (
    <div className="flex items-start gap-2">
      <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-md border">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="Prévia da foto" className="size-full object-contain" />
        ) : (
          <ImageIcon className="size-6 text-muted-foreground" />
        )}
      </div>
      <div className="flex-1 space-y-1">
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => openImageSearch(query)}
            disabled={!query.trim()}
          >
            <SearchIcon className="mr-1 size-4" /> Buscar no Google Imagens
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={handlePaste}>
            <ClipboardPasteIcon className="mr-1 size-4" /> Colar
          </Button>
        </div>
        <Input
          className="h-9"
          placeholder="Endereço da imagem (clique com o botão direito na foto > Copiar endereço da imagem)"
          value={text}
          onChange={(e) => apply(e.target.value)}
        />
        {invalid ? (
          <p className="text-xs text-red-600">Esse endereço não abre uma imagem.</p>
        ) : (
          <></>
        )}
      </div>
    </div>
  );
};

export default PhotoPicker;
