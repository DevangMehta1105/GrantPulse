/**
 * Module B: the single place that calls an LLM. Provider not chosen yet, so the LLM methods
 * (llm_free, llm_fixed) are skipped and only the regex baseline runs. Replace this function
 * with a real call; it gets the full prompt and must return the model's text reply.
 */
export async function callLlm(prompt: string): Promise<string> {
  void prompt;
  throw new Error("no LLM provider configured yet (src/lib/guidelines/llm.ts)");
}
