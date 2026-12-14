"use server";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { requireUser } from "@/lib/supabase/server";

const Estimate = z.object({
  dish: z.string().describe("Short name for the meal, e.g. 'Chicken Caesar salad'"),
  kcal: z.number(),
  protein_g: z.number(),
  carbs_g: z.number(),
  fat_g: z.number(),
  fibre_g: z.number().describe("Dietary fibre in grams"),
  confidence: z.enum(["low", "medium", "high"]),
  note: z.string().describe("One sentence on what the estimate assumes, e.g. portion size"),
});
export type MacroEstimate = z.infer<typeof Estimate>;

/** Estimates macros from a meal photo and/or a description, using Claude. */
export async function estimateMacros(input: { imageBase64?: string; mediaType?: string; description?: string }) {
  await requireUser();
  if (!process.env.ANTHROPIC_API_KEY) return { error: "Macro estimates aren't set up yet (missing ANTHROPIC_API_KEY)." };
  if (!input.imageBase64 && !input.description?.trim()) return { error: "Add a photo or describe the meal first." };
  if (input.imageBase64 && input.imageBase64.length > 7_000_000) return { error: "That photo is too large." };

  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (input.imageBase64) {
    const mt = input.mediaType === "image/png" || input.mediaType === "image/webp" ? input.mediaType : "image/jpeg";
    content.push({ type: "image", source: { type: "base64", media_type: mt, data: input.imageBase64 } });
  }
  content.push({
    type: "text",
    text:
      `Estimate the calories, protein, carbs, fat and fibre for this whole meal as served (one person's portion).` +
      (input.description?.trim() ? `\nWhat the person says about it: ${input.description.trim().slice(0, 500)}` : "") +
      `\nGive realistic numbers for restaurant portions where relevant.`,
  });

  try {
    const client = new Anthropic();
    // If the model declines (e.g. a safety false positive), the API retries on a fallback model automatically.
    const res = await client.beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: betaZodOutputFormat(Estimate) },
      system: "You are a nutritionist who estimates calories and macronutrients from meal photos and descriptions.",
      messages: [{ role: "user", content }],
    });
    if (res.stop_reason === "refusal" || !res.parsed_output) return { error: "Couldn't estimate this one. Try adding a description." };
    const e = res.parsed_output;
    const r = (n: number) => Math.max(0, Math.round(n));
    return { estimate: { ...e, kcal: r(e.kcal), protein_g: r(e.protein_g), carbs_g: r(e.carbs_g), fat_g: r(e.fat_g), fibre_g: r(e.fibre_g) } };
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return { error: "Too many estimates right now. Try again in a minute." };
    if (err instanceof Anthropic.AuthenticationError) return { error: "The Anthropic API key isn't valid." };
    if (err instanceof Anthropic.APIError) return { error: `Estimate failed (${err.status ?? "network"}).` };
    return { error: "Estimate failed." };
  }
}
