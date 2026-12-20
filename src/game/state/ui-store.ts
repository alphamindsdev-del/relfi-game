import { create } from "zustand";

export type LandingPanel =
  | "idle"
  | "play"
  | "join"
  | "login"
  | "signup"
  | "guest"
  | "magic-link"
  | "forgot"
  | "profile";

type Ui = {
  landingPanel: LandingPanel;
  setLandingPanel: (panel: LandingPanel) => void;
};

/**
 * The header lives outside the landing screen, but its account button opens the
 * landing panels. One small store keeps the two in step.
 */
export const useUi = create<Ui>((set) => ({
  landingPanel: "idle",
  setLandingPanel: (landingPanel) => set({ landingPanel }),
}));
