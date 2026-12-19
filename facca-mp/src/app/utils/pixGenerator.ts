// Função para calcular o checksum CRC16
const calculateCRC16 = (payload: string): string => {
  const polynomial = 0x1021; // Polinômio CRC-16-CCITT
  let crc = 0xffff; // Valor inicial do CRC

  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8; // XOR do byte mais significativo
    for (let j = 0; j < 8; j++) {
      // Processa cada bit do byte
      if (crc & 0x8000) {
        crc = (crc << 1) ^ polynomial; // Aplica o polinômio se o bit mais à esquerda for 1
      } else {
        crc <<= 1; // Apenas desloca o CRC
      }
    }
  }

  // Garante que o CRC tenha 16 bits e o retorna como string hexadecimal
  return (crc & 0xffff).toString(16).toUpperCase().padStart(4, "0");
};

function formatLength(value: string): string {
  return value.toString().length.toString().padStart(2, "0");
}

// Monta o "Pix copia e cola" (BR Code). Sem valor, gera um Pix estático em
// que quem paga digita o valor.
export const generatePixUrl = ({
  key,
  name,
  city,
  amountAbs,
  transactionId,
}: {
  key: string; // Chave Pix (e-mail, telefone, CPF, ou chave aleatória)
  name: string; // Nome do recebedor
  city: string; // Cidade do recebedor
  amountAbs?: string; // Valor (formato: "12.34"); vazio = quem paga escolhe
  transactionId?: string; // ID da transação (opcional)
}): string => {
  const formatIndicatorAndPointOfInitMethod = "000201"; // Payload Format Indicator
  const gui = "0014BR.GOV.BCB.PIX";
  const keyInfo = `01${formatLength(key)}${key}`;
  const merchantAccInfo = `26${formatLength(gui + keyInfo)}${gui}${keyInfo}`;
  const categoryCode = "52040000";
  const currency = "5303986"; //BRL
  const transactionAmount = amountAbs
    ? `54${formatLength(amountAbs)}${amountAbs}`
    : "";
  const countryCode = "5802BR";
  const merchantName = `59${formatLength(name)}${name}`;
  const merchantCity = `60${formatLength(city)}${city}`;
  // "***" é o identificador padrão quando não há um txid
  const txidValue = transactionId || "***";
  const txid = `05${formatLength(txidValue)}${txidValue}`;
  const additionalDataField = `62${formatLength(txid)}`;
  const crc16ID = "6304";
  const payload = `${formatIndicatorAndPointOfInitMethod}${merchantAccInfo}${categoryCode}${currency}${transactionAmount}${countryCode}${merchantName}${merchantCity}${additionalDataField}${txid}${crc16ID}`;
  const crc16 = calculateCRC16(payload); // Gera o CRC16 para o payload

  return `${payload}${crc16}`; // Adiciona o CRC16 ao final
};

const NO_MP_DEBT = "Não existem débitos no market place.";

export const generatePixMP = (amount: string, transactionId: string) => {
  const key = process.env.NEXT_PUBLIC_PIX_KEY;
  let name = process.env.NEXT_PUBLIC_PIX_NAME;
  const city = process.env.NEXT_PUBLIC_PIX_CITY;
  if (!key || !name || !city) {
    throw new Error("PIX parameters invalid");
  }
  if (name.length > 25) {
    name = name.slice(0, 25);
  }
  const value = Number(amount);
  if (!value || !transactionId) {
    return NO_MP_DEBT;
  }
  const amountAbs = Math.abs(value).toFixed(2);
  return generatePixUrl({ key, name, city, amountAbs, transactionId });
};

// Pix da FACCA: outra chave, separada da do marketplace. Nome e cidade
// usam os da FACCA se existirem, senão os do marketplace.
// Devolve null quando a chave da FACCA não está configurada.
export const generatePixFacca = (amount?: string) => {
  const key = process.env.NEXT_PUBLIC_FACCA_PIX_KEY;
  let name =
    process.env.NEXT_PUBLIC_FACCA_PIX_NAME || process.env.NEXT_PUBLIC_PIX_NAME;
  const city =
    process.env.NEXT_PUBLIC_FACCA_PIX_CITY || process.env.NEXT_PUBLIC_PIX_CITY;
  if (!key || !name || !city) {
    return null;
  }
  if (name.length > 25) {
    name = name.slice(0, 25);
  }
  const value = Number(amount);
  const amountAbs = value ? Math.abs(value).toFixed(2) : undefined;
  return generatePixUrl({ key, name, city, amountAbs });
};
