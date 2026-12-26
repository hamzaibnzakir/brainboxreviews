/*
  Just enough Liquid to render this app's own theme blocks in the admin, so the Widgets page shows
  the storefront's markup instead of a copy that drifts. It knows the tags and filters those blocks
  use and throws on anything else; tests/widget-preview.test.ts renders every block with it.
*/

type Value = unknown;
type Scope = Record<string, Value>;
type Node =
  | { is: "text"; text: string }
  | { is: "out"; expr: string }
  | { is: "assign"; name: string; expr: string }
  | { is: "capture"; name: string; body: Node[] }
  | { is: "if"; branches: Array<{ when: string | null; not?: boolean; body: Node[] }> }
  | { is: "for"; name: string; from: string; to: string; body: Node[] }
  | { is: "render"; file: string; args: Array<[string, string]> };

export interface LiquidFiles {
  /** Snippet name -> source. */
  snippets: Record<string, string>;
  strings: Record<string, string>;
  asset: (name: string) => string;
}

const text = (v: Value) => (v === null || v === undefined ? "" : String(v));
const blank = (v: Value) => v === null || v === undefined || v === false || text(v).trim() === "";
const escape = (v: Value) => text(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? "&#39;");
const num = (v: Value) => Number(v) || 0;

const filters = (files: LiquidFiles): Record<string, (v: Value, ...args: Value[]) => Value> => ({
  append: (v, a) => text(v) + text(a),
  prepend: (v, a) => text(a) + text(v),
  replace: (v, a, b) => text(v).split(text(a)).join(text(b)),
  downcase: (v) => text(v).toLowerCase(),
  default: (v, a) => (v === null || v === undefined || v === false || v === "" ? a : v),
  plus: (v, a) => num(v) + num(a),
  minus: (v, a) => num(v) - num(a),
  times: (v, a) => num(v) * num(a),
  divided_by: (v, a) => (Number.isInteger(a) ? Math.floor(num(v) / num(a)) : num(v) / num(a)),
  floor: (v) => Math.floor(num(v)),
  ceil: (v) => Math.ceil(num(v)),
  round: (v, a) => Number(num(v).toFixed(num(a))),
  escape,
  escape_once: (v) => escape(text(v).replace(/&(amp|lt|gt|quot|#39);/g, (_, e: string) => ({ amp: "&", lt: "<", gt: ">", quot: '"' })[e] ?? "'")),
  json: (v) => (v === undefined ? "null" : JSON.stringify(v)).replace(/</g, "\\u003c"),
  t: (v) => escape(files.strings[text(v).replace("brainbox.", "")] ?? text(v)),
  asset_url: (v) => files.asset(text(v)),
  stylesheet_tag: (v) => `<link rel="stylesheet" href="${escape(v)}">`,
});

const outside = (split: string) => new RegExp(`${split}(?=(?:[^'"]|'[^']*'|"[^"]*")*$)`);

function read(raw: string, scope: Scope): Value {
  const s = raw.trim();
  const quoted = /^(?:'([^']*)'|"([^"]*)")$/.exec(s);
  if (quoted) return quoted[1] ?? quoted[2];
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  if (s === "true" || s === "false") return s === "true";
  if (s === "nil" || s === "null" || s === "") return null;
  if (!/^[\w.-]+$/.test(s)) throw new Error(`Liquid: can't read "${s}"`);
  return s.split(".").reduce<Value>((v, key) => (v as Scope | null | undefined)?.[key], scope);
}

function evaluate(expr: string, scope: Scope, files: LiquidFiles): Value {
  const [first, ...rest] = expr.split(outside("\\|"));
  const known = filters(files);
  return rest.reduce<Value>((value, call) => {
    const [name, args = ""] = call.trim().split(/:([\s\S]*)/);
    const filter = known[name.trim()];
    if (!filter) throw new Error(`Liquid: unknown filter "${name.trim()}"`);
    return filter(value, ...(args.trim() ? args.split(outside(",")).map((a) => read(a, scope)) : []));
  }, read(first, scope));
}

function holds(condition: string, scope: Scope): boolean {
  const or = condition.split(outside("\\sor\\s"));
  if (or.length > 1) return or.some((c) => holds(c, scope));
  const and = condition.split(outside("\\sand\\s"));
  if (and.length > 1) return and.every((c) => holds(c, scope));
  const [left, op, right] = condition.trim().split(outside("\\s+(==|!=|>=|<=|>|<|contains)\\s+"));
  const a = read(left, scope);
  if (!op) return a !== null && a !== undefined && a !== false;
  const equal = right === "blank" || right === "empty" ? blank(a) : a === read(right, scope) || (a ?? null) === read(right, scope);
  if (op === "==") return equal;
  if (op === "!=") return !equal;
  const b = read(right, scope);
  if (op === "contains") return Array.isArray(a) ? a.includes(b) : text(a).includes(text(b));
  return { ">": num(a) > num(b), "<": num(a) < num(b), ">=": num(a) >= num(b), "<=": num(a) <= num(b) }[op]!;
}

function parse(source: string): Node[] {
  const parts = source
    .replace(/\{% schema %\}[\s\S]*?\{% endschema %\}/, "")
    .replace(/\s*(\{[{%])-/g, "$1")
    .replace(/-([%}]\})\s*/g, "$1")
    .replace(/\{%\s*comment\s*%\}[\s\S]*?\{%\s*endcomment\s*%\}/g, "")
    .split(/(\{%[\s\S]*?%\}|\{\{[\s\S]*?\}\})/);
  let at = 0;
  /** Reads nodes up to one of the closing tags and leaves that tag to the caller. */
  const block = (...ends: string[]): { body: Node[]; end: string; rest: string } => {
    const body: Node[] = [];
    while (at < parts.length) {
      const part = parts[at++];
      if (part.startsWith("{{")) body.push({ is: "out", expr: part.slice(2, -2) });
      else if (!part.startsWith("{%")) body.push({ is: "text", text: part });
      else {
        const [, tag, rest] = /^\{%\s*(\w+)\s*([\s\S]*?)\s*%\}$/.exec(part)!;
        if (ends.includes(tag)) return { body, end: tag, rest };
        body.push(node(tag, rest));
      }
    }
    if (ends.length) throw new Error(`Liquid: missing ${ends.join(" or ")}`);
    return { body, end: "", rest: "" };
  };
  const node = (tag: string, rest: string): Node => {
    if (tag === "assign") {
      const [name, expr] = rest.split(/\s*=\s*([\s\S]*)/);
      return { is: "assign", name, expr };
    }
    if (tag === "capture") return { is: "capture", name: rest, body: block("endcapture").body };
    if (tag === "render") {
      const [file, ...args] = rest.split(outside(","));
      return { is: "render", file: text(read(file, {})), args: args.map((a) => a.split(/:([\s\S]*)/).slice(0, 2).map((x) => x.trim()) as [string, string]) };
    }
    if (tag === "for") {
      const range = /^(\w+)\s+in\s+\((.+?)\.\.(.+?)\)$/.exec(rest);
      if (!range) throw new Error(`Liquid: only number ranges can be looped, not "${rest}"`);
      return { is: "for", name: range[1], from: range[2], to: range[3], body: block("endfor").body };
    }
    if (tag === "if" || tag === "unless") {
      const close = `end${tag}`;
      const branches: Array<{ when: string | null; not?: boolean; body: Node[] }> = [];
      let when: string | null = rest;
      let end = "";
      while (end !== close) {
        const next = block("elsif", "else", close);
        branches.push({ when, not: tag === "unless" && !branches.length, body: next.body });
        end = next.end;
        when = end === "elsif" ? next.rest : null;
      }
      return { is: "if", branches };
    }
    throw new Error(`Liquid: unknown tag "${tag}"`);
  };
  return block().body;
}

function run(nodes: Node[], scope: Scope, files: LiquidFiles): string {
  return nodes
    .map((n) => {
      switch (n.is) {
        case "text":
          return n.text;
        case "out":
          return text(evaluate(n.expr, scope, files));
        case "assign":
          scope[n.name] = evaluate(n.expr, scope, files);
          return "";
        case "capture":
          scope[n.name] = run(n.body, scope, files);
          return "";
        case "if": {
          const branch = n.branches.find((b) => b.when === null || holds(b.when, scope) !== Boolean(b.not));
          return branch ? run(branch.body, scope, files) : "";
        }
        case "for": {
          let out = "";
          for (let i = num(read(n.from, scope)); i <= num(read(n.to, scope)); i++) out += run(n.body, Object.assign(scope, { [n.name]: i }), files);
          return out;
        }
        case "render":
          if (!(n.file in files.snippets)) throw new Error(`Liquid: no snippet "${n.file}"`);
          return run(parse(files.snippets[n.file]), Object.fromEntries(n.args.map(([k, v]) => [k, read(v, scope)])), files);
      }
    })
    .join("");
}

/** A theme block's HTML with its settings at their defaults, except the ones given. */
export function renderBlock(source: string, settings: Scope, globals: Scope, files: LiquidFiles): string {
  const schema = JSON.parse(source.split("{% schema %}")[1].split("{% endschema %}")[0]) as { settings: Array<{ id?: string; default?: Value }> };
  const defaults = Object.fromEntries(schema.settings.filter((s) => s.id).map((s) => [s.id!, s.default]));
  return run(parse(source), { ...globals, block: { settings: { ...defaults, ...settings } } }, files);
}
