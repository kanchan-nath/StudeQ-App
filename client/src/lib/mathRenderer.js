const MAX_DEPTH = 12;

export const SYMBOL_MAP = Object.freeze({
  alpha: "α",
  beta: "β",
  gamma: "γ",
  Delta: "Δ",
  delta: "δ",
  pi: "π",
  Sigma: "Σ",
  sigma: "σ",
  theta: "θ",
  lambda: "λ",
  mu: "μ",
  omega: "ω",
  Omega: "Ω",
  infty: "∞",
  pm: "±",
  times: "×",
  cdot: "·",
  le: "≤",
  leq: "≤",
  ge: "≥",
  geq: "≥",
  neq: "≠",
  approx: "≈",
  rightarrow: "→",
  to: "→",
  leftarrow: "←",
  Rightarrow: "⇒",
});

export function tokenizeMathText(input) {
  if (typeof input !== "string" || input.length === 0) return [];
  const tokens = [];
  let i = 0;
  let textStart = 0;

  const flushText = (end) => {
    if (end > textStart) {
      tokens.push({ type: "text", value: input.slice(textStart, end) });
    }
  };

  while (i < input.length) {
    if (input[i] === "\\" && input[i + 1] === "$") {
      flushText(i);
      tokens.push({ type: "text", value: "$" });
      i += 2;
      textStart = i;
      continue;
    }

    if (input[i] === "$" && input[i + 1] === "$") {
      const close = input.indexOf("$$", i + 2);
      const inner = close !== -1 ? input.slice(i + 2, close) : "";
      if (close !== -1 && inner.trim().length > 0) {
        flushText(i);
        tokens.push({ type: "block-math", value: inner.trim() });
        i = close + 2;
        textStart = i;
        continue;
      }
      i += 2;
      continue;
    }

    if (input[i] === "$") {
      const close = input.indexOf("$", i + 1);
      const inner = close !== -1 ? input.slice(i + 1, close) : "";
      if (close !== -1 && inner.trim().length > 0 && !inner.includes("\n")) {
        flushText(i);
        tokens.push({ type: "inline-math", value: inner.trim() });
        i = close + 1;
        textStart = i;
        continue;
      }
    }

    i += 1;
  }

  flushText(input.length);
  return tokens;
}

function readBracedGroup(src, start) {
  if (src[start] !== "{") {
    return { content: src[start] ?? "", nextIndex: start + 1 };
  }
  let depth = 1;
  let i = start + 1;
  while (i < src.length && depth > 0) {
    if (src[i] === "{") depth += 1;
    else if (src[i] === "}") depth -= 1;
    i += 1;
  }
  return {
    content: src.slice(start + 1, depth === 0 ? i - 1 : i),
    nextIndex: i,
  };
}

export function parseLatexExpression(expr, depth = 0) {
  if (typeof expr !== "string" || expr.length === 0) return [];
  if (depth > MAX_DEPTH) return [{ type: "text", value: expr }];

  const nodes = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];

    if (ch === "\\") {
      const match = expr.slice(i + 1).match(/^[A-Za-z]+/);
      if (!match) {
        nodes.push({ type: "text", value: expr[i + 1] ?? "\\" });
        i += 2;
        continue;
      }
      const cmd = match[0];
      i += 1 + cmd.length;

      if (cmd === "frac") {
        while (expr[i] === " ") i += 1;
        const num = readBracedGroup(expr, i);
        i = num.nextIndex;
        while (expr[i] === " ") i += 1;
        const den = readBracedGroup(expr, i);
        i = den.nextIndex;
        nodes.push({
          type: "frac",
          numerator: parseLatexExpression(num.content, depth + 1),
          denominator: parseLatexExpression(den.content, depth + 1),
        });
        continue;
      }

      if (cmd === "sqrt") {
        while (expr[i] === " ") i += 1;
        const rad = readBracedGroup(expr, i);
        i = rad.nextIndex;
        nodes.push({
          type: "sqrt",
          content: parseLatexExpression(rad.content, depth + 1),
        });
        continue;
      }

      if (cmd in SYMBOL_MAP) {
        nodes.push({ type: "text", value: SYMBOL_MAP[cmd] });
        continue;
      }

      nodes.push({ type: "text", value: `\\${cmd}` });
      continue;
    }

    if (ch === "^" || ch === "_") {
      const scriptGroup = readBracedGroup(expr, i + 1);
      i = scriptGroup.nextIndex;
      const base = nodes.pop() ?? { type: "text", value: "" };
      nodes.push({
        type: ch === "^" ? "sup" : "sub",
        base,
        script: parseLatexExpression(scriptGroup.content, depth + 1),
      });
      continue;
    }

    nodes.push({ type: "text", value: ch });
    i += 1;
  }

  return nodes;
}
