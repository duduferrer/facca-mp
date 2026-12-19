// Ajuda para escolher a foto de um produto: abre o Google Imagens numa
// janelinha ao lado e confere se o link colado é mesmo uma imagem.

export const googleImagesUrl = (query: string) =>
  `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(query.trim())}`;

/** Abre a busca do Google Imagens numa janela pequena ao lado. */
export const openImageSearch = (query: string) => {
  const width = 560;
  const height = Math.min(800, window.screen.availHeight - 80);
  const left = Math.max(0, window.screen.availWidth - width - 20);
  window.open(
    googleImagesUrl(query),
    "buscar-foto",
    `popup=yes,width=${width},height=${height},left=${left},top=40`,
  );
};

/** Link aceito como foto: https e de tamanho razoável. */
export const isImageLink = (url: string) =>
  /^https:\/\/\S+$/i.test(url.trim()) && url.trim().length <= 1000;

/**
 * Confere no navegador se o link abre uma imagem (carregando-a, o que
 * funciona mesmo em sites que não deixam ler o arquivo).
 */
export const checkImage = (url: string) =>
  new Promise<boolean>((resolve) => {
    if (!isImageLink(url)) return resolve(false);
    const img = new window.Image();
    const timer = setTimeout(() => resolve(false), 10000);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img.naturalWidth > 0);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(false);
    };
    img.src = url.trim();
  });
