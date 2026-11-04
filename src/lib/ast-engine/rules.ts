import { AstConditionNode, AstNode } from "../types";

/** Every leaf condition in a rule tree, in order. Used to show a scheme's rules before a profile exists. */
export function listLeafRules(node: AstNode | undefined): AstConditionNode[] {
  if (!node) return [];
  if ("field" in node) return [node];
  return node.children.flatMap(listLeafRules);
}
