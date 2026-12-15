/**
 * The set the game is played on.
 *
 * The yellow from the printed card, flat and bright, with one soft wash of
 * light at the top. No grain, no grid, no motion. Screens own every pixel
 * that matters.
 */
export function Background({ tint }: { tint?: string }) {
  void tint;
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
      <div className="absolute inset-0 bg-sun" />
      <div
        className="absolute inset-x-0 top-0 h-[46vh]"
        style={{
          background:
            "radial-gradient(75% 100% at 50% 0%, rgba(255,255,255,0.30), rgba(255,255,255,0.06) 55%, rgba(255,212,0,0) 100%)",
        }}
      />
    </div>
  );
}
