import { parse as parseScript } from "acorn";
import { parse as parseDocument, type DefaultTreeAdapterTypes } from "parse5";

export type AppScriptIssue = "native-dialog" | "invalid-script";

const nativeDialogs = new Set(["alert", "confirm", "prompt", "print"]);
const browserGlobals = new Set(["window", "self", "globalThis"]);
const javascriptType = /^(?:(?:text|application)\/(?:x-)?(?:java|ecma)script(?:1\.[0-5])?|text\/(?:jscript|livescript))$/;
type AstNode = { type: string; [key: string]: unknown };

function isNode(value: unknown): value is AstNode {
  return Boolean(value && typeof value === "object" && "type" in value);
}

function isDialogReference(value: unknown): boolean {
  if (!isNode(value)) return false;
  if (value.type === "Identifier") return nativeDialogs.has(String(value.name));
  if (value.type === "SequenceExpression" && Array.isArray(value.expressions)) {
    return isDialogReference(value.expressions.at(-1));
  }
  if (value.type !== "MemberExpression" || !isNode(value.object) || !isNode(value.property)) return false;
  if (value.object.type !== "Identifier" || !browserGlobals.has(String(value.object.name))) return false;
  return value.computed
    ? value.property.type === "Literal" && nativeDialogs.has(String(value.property.value))
    : value.property.type === "Identifier" && nativeDialogs.has(String(value.property.name));
}

function checkScript(source: string, sourceType: "script" | "module"): AppScriptIssue | undefined {
  let tree: unknown;
  try {
    tree = parseScript(source, { ecmaVersion: "latest", sourceType });
  } catch {
    return "invalid-script";
  }
  const pending: unknown[] = [tree];
  while (pending.length) {
    const node = pending.pop();
    if (!isNode(node)) continue;
    if (
      (node.type === "CallExpression" && isDialogReference(node.callee)) ||
      (node.type === "VariableDeclarator" && isDialogReference(node.init)) ||
      (node.type === "AssignmentExpression" && isDialogReference(node.right))
    ) return "native-dialog";
    for (const child of Object.values(node)) {
      if (Array.isArray(child)) {
        for (const item of child) pending.push(item);
      } else if (isNode(child)) pending.push(child);
    }
  }
}

export function appScriptIssue(html: string): AppScriptIssue | undefined {
  const pending: DefaultTreeAdapterTypes.Node[] = [parseDocument(html)];
  while (pending.length) {
    const node = pending.pop()!;
    if ("childNodes" in node) for (const child of node.childNodes) pending.push(child);
    if (!("attrs" in node)) continue;
    if (node.tagName === "script") {
      const type = (node.attrs.find((attr) => attr.name === "type")?.value ?? "").trim().toLowerCase();
      if (!type || type === "module" || javascriptType.test(type)) {
        const source = node.childNodes.map((child) => "value" in child ? child.value : "").join("");
        const issue = checkScript(source, type === "module" ? "module" : "script");
        if (issue) return issue;
      }
    }
    for (const attribute of node.attrs) {
      if (!attribute.name.startsWith("on")) continue;
      const issue = checkScript(`function handler(event) {\n${attribute.value}\n}`, "script");
      if (issue) return issue;
    }
  }
}
