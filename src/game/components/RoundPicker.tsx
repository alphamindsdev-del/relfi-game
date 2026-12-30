import { useEffect, useState } from "react";
import { sfx } from "../audio/sound";

/** Most rounds a room can play. Longer games recycle the deck's cards. */
export const MAX_ROUNDS = 50;

const PRESETS = [3, 5, 10, 20, 30];

/**
 * Pick how many rounds to play. Presets cover the common choices and Custom
 * takes any number up to MAX_ROUNDS. When the count is larger than the deck,
 * the cards come round again.
 */
export function RoundPicker({
  value,
  max = MAX_ROUNDS,
  cardCount,
  onChange,
  compact = false,
}: {
  value: number;
  max?: number;
  /** Active cards in the deck. Used to explain card repeats. */
  cardCount?: number;
  onChange: (rounds: number) => void;
  compact?: boolean;
}) {
  const cap = Math.max(1, Math.floor(max > 0 ? max : MAX_ROUNDS));
  const presets = PRESETS.filter((p) => p <= cap);
  const isPreset = presets.includes(value);
  const [customOpen, setCustomOpen] = useState(!isPreset);
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  useEffect(() => {
    if (!isPreset) setCustomOpen(true);
  }, [isPreset]);

  function applyCustom() {
    const parsed = parseInt(draft, 10);
    if (!Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    const next = Math.min(cap, Math.max(1, parsed));
    setDraft(String(next));
    if (next !== value) {
      sfx.tick();
      onChange(next);
    }
  }

  const pad = compact ? "px-2.5 py-1" : "px-2.5 py-1.5";
  const active = "border-primary bg-[#fff1a8] text-ink";
  const idle = "border-ink/20 text-muted-foreground hover:bg-[#fff6d6]";

  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5">
        {presets.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => {
              sfx.tick();
              setCustomOpen(false);
              onChange(r);
            }}
            className={`rounded-lg border-2 ${pad} font-label text-[11px] transition-colors ${
              !customOpen && value === r ? active : idle
            }`}
          >
            {r}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            sfx.tick();
            setCustomOpen(true);
          }}
          className={`rounded-lg border-2 ${pad} font-label text-[11px] transition-colors ${
            customOpen || !isPreset ? active : idle
          }`}
        >
          Custom
        </button>
      </div>
      {(customOpen || !isPreset) && (
        <div className="mt-2 flex items-center gap-2">
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={cap}
            value={draft}
            onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, "").slice(0, 3))}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyCustom();
              }
            }}
            onBlur={applyCustom}
            aria-label="Custom number of rounds"
            className="w-20 rounded-lg border-2 border-ink bg-white px-2.5 py-1.5 text-sm font-bold outline-none focus:border-primary"
          />
          <span className="text-xs font-semibold text-muted-foreground">rounds</span>
          <button
            type="button"
            onClick={applyCustom}
            className="rounded-lg border-2 border-ink bg-white px-3 py-1.5 font-label text-[10px] uppercase tracking-[0.06em] text-ink transition-colors hover:bg-[#fff1a8]"
          >
            Set
          </button>
        </div>
      )}
      <p className="mt-2 text-[11px] font-medium text-muted-foreground">
        {cardCount && cardCount > 0 && value > cardCount
          ? `Cards repeat after ${cardCount} rounds. Up to ${cap}.`
          : `Up to ${cap} rounds.${cardCount && cardCount > 0 ? ` Cards repeat after ${cardCount}.` : ""}`}
      </p>
    </div>
  );
}
