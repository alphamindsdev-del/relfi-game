import { QRCodeSVG } from "qrcode.react";
import { Check, Copy, Link2 } from "lucide-react";
import { useState } from "react";
import { useGame } from "../state/store";
import { sfx } from "../audio/sound";

export function RoomCodeDisplay({ code, joinUrl }: { code: string; joinUrl?: string }) {
  const soundOn = useGame((s) => s.soundOn);
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const url =
    joinUrl ?? (typeof window !== "undefined" ? `${window.location.origin}/?join=${code}` : `/?join=${code}`);

  const copy = async (value: string, kind: "code" | "link") => {
    try {
      await navigator.clipboard?.writeText(value);
      if (soundOn) sfx.correct();
      setCopied(kind);
      setTimeout(() => setCopied(null), 1600);
    } catch {
      /* clipboard denied — the value is on screen anyway */
    }
  };

  return (
    <div className="panel grid gap-4 p-3.5 sm:grid-cols-[auto_1fr] sm:items-center sm:p-4">
      <div className="mx-auto rounded-2xl bg-white p-2 shadow-[0_10px_40px_-12px_rgba(139,92,246,0.5)]">
        <QRCodeSVG value={url} size={104} bgColor="#ffffff" fgColor="#0B0B0D" level="M" />
      </div>

      <div className="min-w-0">
        <div className="eyebrow">Room code</div>
        <button
          onClick={() => copy(code, "code")}
          className="mt-1.5 flex items-center gap-1.5 sm:gap-2"
          title="Copy room code"
        >
          {code.split("").map((char, i) => (
            <span
              key={`${char}-${i}`}
              className="grid h-10 w-8 place-items-center rounded-lg border border-white/10 bg-white/[0.04] font-mono text-xl font-bold text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-colors hover:border-primary/40 sm:h-11 sm:w-9 sm:text-2xl"
            >
              {char}
            </span>
          ))}
          <span className="ml-1 grid h-8 w-8 place-items-center rounded-full text-muted-foreground">
            {copied === "code" ? <Check className="h-4 w-4 text-primary" /> : <Copy className="h-4 w-4" />}
          </span>
        </button>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button
            onClick={() => copy(url, "link")}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
          >
            {copied === "link" ? <Check className="h-3.5 w-3.5 text-primary" /> : <Link2 className="h-3.5 w-3.5" />}
            {copied === "link" ? "Invite link copied" : "Copy invite link"}
          </button>
          <span className="text-[11px] text-muted-foreground">Scan the QR to join on a phone</span>
        </div>
      </div>
    </div>
  );
}
