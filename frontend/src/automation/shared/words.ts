/** Letters, vowel signs (Hindi matras) and digits count as words; spaces, punctuation and emoji separate them. */
const NOT_WORD = /[^\p{L}\p{M}\p{N}]+/u;

/** "Employee name" as "Employee_name", to use as {{Employee_name}}. Empty when it has no English letter or digit. */
export function wordFor(key: string): string {
  const word = key.normalize("NFKD").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  return (/^\d/.test(word) ? `f${word}` : word).slice(0, 40);
}

/** The word for each heading of a sheet. An empty heading has none, and no two are the same. */
export function columnWords(heads: string[]): string[] {
  const used = new Set<string>();
  return heads.map((head, i) => {
    if (!head.trim()) return "";
    let word = wordFor(head) || `column${i + 1}`;
    if (used.has(word)) word = `${word.slice(0, 36)}_${i + 1}`;
    used.add(word);
    return word;
  });
}

/** The form in which two texts are compared: lower case, single spaces, no punctuation. Emoji-only text stays as it is. */
export function normalise(text: string): string {
  const plain = text.normalize("NFKC").toLowerCase().trim();
  return plain.split(NOT_WORD).filter(Boolean).join(" ") || plain;
}
