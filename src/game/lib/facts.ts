/** Facts Today principles used by FLIP TO FACT rounds. */
export const FLIP_PRINCIPLES = [
  { code: "A", name: "Act for Yourself", meaning: "Think independently instead of relying only on hierarchy or titles." },
  { code: "R", name: "Relax the Rules", meaning: "Allow flexibility, nuance and alternative perspectives." },
  { code: "O", name: "Observe Deeply", meaning: "Look beyond simple explanations and consider multiple factors." },
  { code: "P", name: "Play It Fair", meaning: "Encourage equality, shared voice and balanced participation." },
  { code: "E", name: "Examine the Proof", meaning: "Look for solid support and verified evidence before accepting claims." },
] as const;

export type FlipCode = "A" | "R" | "O" | "P" | "E";

export type FlipPrinciple = { code: FlipCode; name: string; meaning: string };

export function getFlipPrinciple(code?: string | null): FlipPrinciple | undefined {
  if (!code) return undefined;
  return FLIP_PRINCIPLES.find((p) => p.code === code.toUpperCase());
}

/** The matching Facts Today principle for a fiction pattern: F1->A, F2->R, F3->O, F4->P, F5->E. */
export function flipPrincipleForCategory(shortCode?: string | null, name?: string | null): FlipCode {
  const code = (shortCode || "").trim().toUpperCase();
  const map: Record<string, FlipCode> = { F1: "A", F2: "R", F3: "O", F4: "P", F5: "E" };
  if (map[code]) return map[code];
  const n = (name || "").trim().toLowerCase();
  if (n.includes("authority")) return "A";
  if (n.includes("rigidity")) return "R";
  if (n.includes("oversimpl")) return "O";
  if (n.includes("power")) return "P";
  if (n.includes("evidence")) return "E";
  return "A";
}
