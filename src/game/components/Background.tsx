/**
 * The set the game is played on.
 *
 * A bright, almost empty canvas: white with one soft green wash at the top.
 * No grain, no grid, no motion. Screens own every pixel that matters.
 */
export function Background({ tint }: { tint?: string }) {
  void tint;
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
      <div className="absolute inset-0 bg-white" />
      <div
        className="absolute inset-x-0 top-0 h-[42vh]"
        style={{
          background:
            "radial-gradient(70% 100% at 50% 0%, rgba(88, 204, 2, 0.10), rgba(88, 204, 2, 0.03) 55%, rgba(255,255,255,0) 100%)",
        }}
      />
    </div>
  );
}
