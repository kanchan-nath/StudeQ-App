import React, { useMemo } from "react";
import { tokenizeMathText, parseLatexExpression } from "../../lib/mathRenderer.js";

function renderMathNodes(nodes, prefix = "m") {
  return nodes.map((node, idx) => {
    const key = `${prefix}-${idx}`;
    if (node.type === "text") {
      return <React.Fragment key={key}>{node.value}</React.Fragment>;
    }
    if (node.type === "frac") {
      return (
        <span
          key={key}
          className="inline-flex flex-col items-center align-middle mx-1 leading-tight text-[0.88em]"
        >
          <span className="px-0.5">{renderMathNodes(node.numerator, `${key}-n`)}</span>
          <span className="w-full border-t border-[#1c1926] my-0.5" />
          <span className="px-0.5">{renderMathNodes(node.denominator, `${key}-d`)}</span>
        </span>
      );
    }
    if (node.type === "sqrt") {
      return (
        <span key={key} className="inline-flex items-baseline">
          <span aria-hidden="true">√</span>
          <span className="border-t border-[#1c1926] px-0.5">
            {renderMathNodes(node.content, `${key}-r`)}
          </span>
        </span>
      );
    }
    if (node.type === "sup") {
      return (
        <React.Fragment key={key}>
          {renderMathNodes([node.base], `${key}-b`)}
          <sup className="text-[0.72em] leading-none">
            {renderMathNodes(node.script, `${key}-s`)}
          </sup>
        </React.Fragment>
      );
    }
    if (node.type === "sub") {
      return (
        <React.Fragment key={key}>
          {renderMathNodes([node.base], `${key}-b`)}
          <sub className="text-[0.72em] leading-none">
            {renderMathNodes(node.script, `${key}-s`)}
          </sub>
        </React.Fragment>
      );
    }
    return null;
  });
}

export default function MathText({ text, className = "" }) {
  const tokens = useMemo(() => tokenizeMathText(String(text ?? "")), [text]);

  if (!tokens.length) return null;

  return (
    <span className={className}>
      {tokens.map((tok, idx) => {
        if (tok.type === "text") {
          return <React.Fragment key={idx}>{tok.value}</React.Fragment>;
        }
        const ast = parseLatexExpression(tok.value);
        if (tok.type === "block-math") {
          return (
            <span
              key={idx}
              data-testid="block-math"
              className="block my-2.5 px-4 py-2.5 rounded-xl bg-[#efe9fd]/65 border border-[#e9e4d9] text-[#1c1926] font-display-serif text-base text-center overflow-x-auto"
            >
              {renderMathNodes(ast, `b-${idx}`)}
            </span>
          );
        }
        return (
          <span
            key={idx}
            data-testid="inline-math"
            className="inline-flex items-baseline gap-0.5 px-1.5 py-0.5 rounded bg-[#efe9fd] text-[#5b21b6] font-display-serif text-[0.95em]"
          >
            {renderMathNodes(ast, `i-${idx}`)}
          </span>
        );
      })}
    </span>
  );
}
