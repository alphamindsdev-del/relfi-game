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
    <div className="panel grid gap-4 p-3.5 sm:grid-cols-[auto_1fr] sm:items-center sm:gap-6 sm:p-5">
      <div className="mx-auto h-24 w-24 rounded-2xl border-2 border-ink bg-white p-2 sm:h-[108px] sm:w-[108px]">
        <QRCodeSVG
          value={url}
          size={108}
          bgColor="#ffffff"
          fgColor="#101012"
          level="M"
          className="h-full w-full"
        />
      </div>

      <div className="min-w-0">
        <div className="eyebrow text-center sm:text-left">Room code</div>
        <div className="mt-2 flex items-center justify-center gap-1.5 sm:justify-start sm:gap-2">
          <button
            onClick={() => copy(code, "code")}
            className="flex items-center gap-1.5 sm:gap-2"
            title="Copy room code"
          >
            {code.split("").map((char, i) => (
              <span
                key={`${char}-${i}`}
                className="font-code grid h-11 w-9 place-items-center rounded-lg border-2 border-ink bg-ink text-2xl leading-none text-white shadow-[2px_2px_0_#1FC8DC] transition-transform hover:-translate-y-0.5 sm:h-12 sm:w-10 sm:text-[26px]"
              >
                {char}
              </span>
            ))}
          </button>
          <button
            onClick={() => copy(code, "code")}
            title="Copy room code"
            aria-label="Copy room code"
            className="ml-1 grid h-9 w-9 place-items-center rounded-full border-2 border-ink bg-white text-ink transition-colors hover:bg-[#fff1a8]"
          >
            {copied === "code" ? <Check className="h-4 w-4 text-[#08717d]" /> : <Copy className="h-4 w-4" />}
          </button>
        </div>

        <div className="mt-3 flex justify-center sm:justify-start">
          <button
            onClick={() => copy(url, "link")}
            className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-white px-3 py-1.5 font-label text-[10px] uppercase tracking-[0.08em] text-ink transition-colors hover:bg-[#fff1a8]"
          >
            {copied === "link" ? (
              <Check className="h-3.5 w-3.5 text-[#08717d]" />
            ) : (
              <Link2 className="h-3.5 w-3.5" />
            )}
            {copied === "link" ? "Invite link copied" : "Copy invite link"}
          </button>
        </div>
      </div>
    </div>
  );
}
