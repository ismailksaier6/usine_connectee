// Équation de conversion d'une variable : x = valeur brute lue sur l'automate.
// Autorisé : nombres (point ou virgule), x, + - * / et parenthèses. Ex. « x / 100 ».
// Lue par ce petit analyseur, jamais par eval : un texte saisi ne peut pas exécuter de code.

const MAX_LENGTH = 100;

function tokenize(text) {
  const tokens = [];
  const pattern = /\s*(?:(\d+(?:[.,]\d+)?|[.,]\d+)|([xX])|([-+*/()]))/y;
  let pos = 0; // suivi à part : un exec qui échoue remet lastIndex à 0
  let match;
  while (pos < text.length && (match = pattern.exec(text))) {
    pos = pattern.lastIndex;
    if (match[1]) tokens.push({ type: "num", value: Number(match[1].replace(",", ".")) });
    else if (match[2]) tokens.push({ type: "x" });
    else tokens.push({ type: match[3] });
  }
  const rest = text.slice(pos).trim();
  if (rest) throw new Error(`caractère non autorisé : « ${rest[0]} »`);
  return tokens;
}

// Renvoie une fonction (x) => valeur convertie ; lève une erreur si l'équation est invalide
function compileFormula(text) {
  if (typeof text !== "string" || !text.trim()) throw new Error("équation vide");
  if (text.length > MAX_LENGTH) throw new Error(`${MAX_LENGTH} caractères maximum`);

  const tokens = tokenize(text);
  let pos = 0;
  const peek = () => tokens[pos]?.type;

  // expression = terme (("+" | "-") terme)*
  function expression() {
    let left = term();
    while (peek() === "+" || peek() === "-") {
      const op = tokens[pos++].type;
      const l = left, r = term();
      left = op === "+" ? (x) => l(x) + r(x) : (x) => l(x) - r(x);
    }
    return left;
  }

  // terme = facteur (("*" | "/") facteur)*
  function term() {
    let left = factor();
    while (peek() === "*" || peek() === "/") {
      const op = tokens[pos++].type;
      const l = left, r = factor();
      left = op === "*" ? (x) => l(x) * r(x) : (x) => l(x) / r(x);
    }
    return left;
  }

  // facteur = ("-" | "+") facteur | nombre | x | "(" expression ")"
  function factor() {
    const token = tokens[pos++];
    if (!token) throw new Error("équation incomplète");
    if (token.type === "-") { const f = factor(); return (x) => -f(x); }
    if (token.type === "+") return factor();
    if (token.type === "num") return () => token.value;
    if (token.type === "x") return (x) => x;
    if (token.type === "(") {
      const inner = expression();
      if (tokens[pos++]?.type !== ")") throw new Error("parenthèse fermante manquante");
      return inner;
    }
    throw new Error(`« ${token.type} » mal placé`);
  }

  const fn = expression();
  if (pos < tokens.length) throw new Error(`« ${tokens[pos].type === "num" ? tokens[pos].value : tokens[pos].type} » en trop`);
  if (!tokens.some((t) => t.type === "x")) throw new Error("l'équation doit utiliser x (valeur brute)");
  return fn;
}

// Valeur affichée : brute sans équation ; null si le calcul n'a pas de sens (division par 0)
const compiled = new Map(); // une compilation par équation, pas une par mesure

function applyFormula(formula, raw) {
  if (!formula) return raw;
  try {
    if (!compiled.has(formula)) compiled.set(formula, compileFormula(formula));
    const value = compiled.get(formula)(raw);
    // toPrecision : 1976 * 0.01 donne 19.76 et pas 19.760000000000002
    return Number.isFinite(value) ? Number(value.toPrecision(12)) : null;
  } catch {
    return raw; // équation enregistrée avant une règle plus stricte : on montre la valeur brute
  }
}

module.exports = { compileFormula, applyFormula };
