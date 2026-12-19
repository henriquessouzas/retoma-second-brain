const ENDINGS: readonly (readonly [plural: RegExp, singular: string, singularEnd: RegExp, plurals: readonly string[]])[] = [
  [/(?:oes|aes|aos)$/, "ao", /ao$/, ["oes", "aes", "aos"]],
  [/ais$/, "al", /al$/, ["ais"]],
  [/eis$/, "el", /el$/, ["eis"]],
  [/ois$/, "ol", /ol$/, ["ois"]],
  [/ns$/, "m", /m$/, ["ns"]],
];

/**
 * Singular e plural em português, sem acento, como o índice guarda. É uma
 * aproximação: uma forma inventada não existe no índice e não atrapalha.
 * Palavras curtas ficam de fora, porque "mais" viraria "mal".
 */
function variants(word: string): string[] {
  const plain = word.normalize("NFD").replace(/\p{M}/gu, "");
  if (plain.length < 5) return [];
  for (const [plural, singular, singularEnd, plurals] of ENDINGS) {
    if (plural.test(plain)) return [plain.replace(plural, singular)];
    if (singularEnd.test(plain)) return plurals.map((ending) => plain.replace(singularEnd, ending));
  }
  if (/[rzs]es$/.test(plain)) return [plain.slice(0, -2), plain.slice(0, -1)];
  return plain.endsWith("s") ? [plain.slice(0, -1)] : [];
}

/**
 * Transforma texto livre em uma consulta FTS5, ou null se não sobrar palavra.
 * Cada palavra vai entre aspas, para operadores e pontuação não virarem
 * sintaxe. As de quatro letras ou mais casam pelo começo: "decis" acha "decisão".
 */
export function ftsQuery(text: string): string | null {
  const words = text.normalize("NFC").toLowerCase().match(/[\p{L}\p{N}\p{M}]{2,}/gu) ?? [];
  const terms = new Set(
    words.flatMap((word) => [`"${word}"${word.length >= 4 ? "*" : ""}`, ...variants(word).map((v) => `"${v}"`)]),
  );
  return terms.size ? [...terms].join(" OR ") : null;
}
