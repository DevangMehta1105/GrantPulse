/**
 * Module B: the single place that calls an LLM.
 *
 * Provider: Google Gemini, free tier (Google AI Studio API key, no billing account needed).
 * Plain REST with Node's built-in fetch, so no extra package.
 *
 *   GEMINI_API_KEY   required, in .env.local (get one at https://aistudio.google.com/apikey)
 *   GEMINI_MODEL     optional, default "gemini-3.5-flash". The newest Flash models (3.7, 3.8 and
 *                    the "gemini-flash-latest" alias) were overloaded for free users on
 *                    2026-11-24 (HTTP 503 "high demand"). Use ONE model for the whole evaluation
 *                    and record it in the report; switching mid-run mixes results.
 *
 * Every reply is cached in data/guidelines/llm-replies/<hash>.txt (hash of model + prompt).
 * Re-running extract therefore costs no quota, the results are reproducible, and if the
 * free daily quota runs out mid-run, the next run continues where it stopped.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const CACHE_DIR = "data/guidelines/llm-replies";
const API = "https://generativelanguage.googleapis.com/v1beta/models";

export const llmModel = () => process.env.GEMINI_MODEL || "gemini-3.5-flash";

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

export async function callLlm(prompt: string): Promise<string> {
  const model = llmModel();
  const key = createHash("sha256").update(model + "\n" + prompt).digest("hex").slice(0, 24);
  const cacheFile = `${CACHE_DIR}/${key}.txt`;
  if (existsSync(cacheFile)) return readFileSync(cacheFile, "utf8");

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set (add it to .env.local)");

  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${API}/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0 } // as repeatable as the API allows
      })
    });
    const body = await res.json().catch(() => ({}));

    if (res.status === 429 || res.status === 503) {
      const msg: string = body?.error?.message ?? "";
      if (/per ?day|daily/i.test(msg)) throw new Error(`Gemini daily free quota used up. Re-run tomorrow; finished replies are cached. (${msg.slice(0, 120)})`);
      if (attempt >= 5) {
        const hint = res.status === 503 ? ` "${model}" is overloaded on Google's side (not your quota). Try later, or set GEMINI_MODEL in .env.local (e.g. gemini-2.5-flash) and re-run ALL schemes with it.` : "";
        throw new Error(`Gemini still unavailable after ${attempt} tries: ${msg.slice(0, 120)}${hint}`);
      }
      const hint = /retry in ([\d.]+)s/i.exec(msg);
      const wait = hint ? Math.ceil(parseFloat(hint[1]) * 1000) + 1000 : 20000 * attempt;
      console.log(`  rate-limited, waiting ${Math.round(wait / 1000)} s...`);
      await sleep(wait);
      continue;
    }
    if (!res.ok) throw new Error(`Gemini API ${res.status}: ${body?.error?.message ?? res.statusText}`);

    const parts: { text?: string; thought?: boolean }[] = body?.candidates?.[0]?.content?.parts ?? [];
    const text = parts.filter(p => !p.thought).map(p => p.text ?? "").join("");
    if (!text) throw new Error(`Gemini returned no text (finishReason: ${body?.candidates?.[0]?.finishReason ?? body?.promptFeedback?.blockReason ?? "unknown"})`);

    mkdirSync(CACHE_DIR, { recursive: true });
    writeFileSync(cacheFile, text);
    return text;
  }
}
