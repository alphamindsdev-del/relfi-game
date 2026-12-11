import { useEffect, useRef, useState } from "react";
import { sfx } from "../audio/sound";
import { setIntensity } from "../audio/music";
import { useGame } from "../state/store";

export function CountdownRing({
  seconds,
  endsAt,
  onDone,
  size = 96,
}: {
  seconds: number;
  endsAt?: number;
  onDone?: () => void;
  size?: number;
}) {
  const [remaining, setRemaining] = useState(endsAt ? Math.max(0, (endsAt - Date.now()) / 1000) : seconds);
  const soundOn = useGame((s) => s.soundOn);
  const doneRef = useRef(false);
  const lastSecond = useRef(-1);

  useEffect(() => {
    doneRef.current = false;
    lastSecond.current = -1;
    const compute = () => (endsAt ? Math.max(0, (endsAt - Date.now()) / 1000) : seconds);
    setRemaining(compute());
    const iv = window.setInterval(() => {
      const r = compute();
      setRemaining(r);

      // Sound tracks the pressure curve: a rising cue each second inside ten,
      // a heartbeat inside five, then a hard alarm for the last three.
      const sec = Math.ceil(r);
      if (r > 0 && sec !== lastSecond.current && sec <= 10) {
        lastSecond.current = sec;
        if (soundOn) {
          if (sec > 5) sfx.pressure(1 - (sec - 5) / 6);
          else if (sec > 3) {
            sfx.heartbeat();
            sfx.tick();
          } else sfx.urgent();
        }
      }
      if (r > 0 && r <= 10) setIntensity(1);
      if (r <= 0 && !doneRef.current) {
        doneRef.current = true;
        window.clearInterval(iv);
        onDone?.();
      }
    }, 100);
    return () => {
      window.clearInterval(iv);
      setIntensity(0.62);
    };
  }, [seconds, endsAt, onDone, soundOn]);

  const pct = seconds > 0 ? remaining / seconds : 0;
  const stroke = 6;
  const r = size / 2 - stroke;
  const circumference = 2 * Math.PI * r;
  const offset = circumference * (1 - pct);
  const critical = remaining > 0 && remaining <= 5;
  const color =
    pct > 0.5 ? "var(--primary)" : pct > 0.2 ? "var(--warning)" : "var(--destructive)";

  return (
    <div
      className={`relative inline-flex ${critical ? "animate-heartbeat" : ""}`}
      style={{ width: size, height: size }}
      aria-live={critical ? "assertive" : "off"}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} className="fill-none stroke-white/10" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={critical ? stroke + 2 : stroke}
          strokeLinecap="round"
          className="fill-none transition-[stroke-dashoffset]"
          style={{
            stroke: color,
            strokeDasharray: circumference,
            strokeDashoffset: offset,
            filter: `drop-shadow(0 0 ${critical ? 16 : 8}px ${color})`,
          }}
        />
      </svg>
      <div className="pointer-events-none absolute inset-0 grid place-items-center">
        <span
          className="font-mono font-bold tabular-nums"
          style={{ fontSize: size * 0.28, color }}
        >
          {Math.ceil(remaining)}
        </span>
      </div>
    </div>
  );
}
