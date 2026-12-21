import { create } from "zustand";
import type Client from "@cloudflare/realtimekit";
import * as api from "../lib/api";
import { setVoiceDuck } from "../audio/music";

export type VoiceParticipant = {
  id: string;
  name: string;
  muted: boolean;
  self?: boolean;
};

export type VoiceStatus = "idle" | "joining" | "live" | "error";

type VoiceState = {
  status: VoiceStatus;
  muted: boolean;
  participants: VoiceParticipant[];
  error: string;
  needsAudioUnlock: boolean;
  /** Room code of the voice table this client is attached to. */
  joinedRoom: string;
  panelOpen: boolean;
  join: (roomCode: string) => Promise<void>;
  leave: () => void;
  toggleMute: () => Promise<void>;
  unlockAudio: () => Promise<void>;
  setPanelOpen: (open: boolean) => void;
};

let meeting: Client | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let attempt = 0;
let joining = false;
/** Counts "the browser blocked remote audio playback" events from the SDK. */
let autoplayErrors = 0;

function clearPoll() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

function sameParticipants(a: VoiceParticipant[], b: VoiceParticipant[]) {
  return (
    a.length === b.length &&
    a.every(
      (p, i) =>
        p.id === b[i].id &&
        p.name === b[i].name &&
        p.muted === b[i].muted &&
        p.self === b[i].self
    )
  );
}

function snapshot() {
  if (!meeting) return null;
  const self = meeting.self;
  const remote = meeting.participants.joined.toArray();
  const participants: VoiceParticipant[] = [
    { id: "self", name: "You", muted: !self.audioEnabled, self: true },
    ...remote
      .filter((p) => p.id !== self.peerId)
      .map((p) => ({ id: p.id, name: p.name || "Player", muted: !p.audioEnabled })),
  ];
  return { muted: !self.audioEnabled, participants, joined: !!self.roomJoined };
}

function refresh(forceStatus = false) {
  const snap = snapshot();
  if (!snap) return;
  const state = useVoiceRoom.getState();
  const status = forceStatus ? "live" : snap.joined ? "live" : state.status;
  if (
    state.status === status &&
    state.muted === snap.muted &&
    sameParticipants(state.participants, snap.participants)
  ) {
    return;
  }
  // Duck the game soundtrack while the voice table is live, so players do not
  // have to mute the music by hand. Every exit path calls dispose/leave, which
  // clears the duck.
  setVoiceDuck(status === "live");
  useVoiceRoom.setState({
    status,
    muted: snap.muted,
    participants: snap.participants,
  });
}

function micBlockedMessage(reason?: string): string {
  if (reason === "SYSTEM_DENIED") {
    return "Your device blocks the microphone. Allow microphone access for your browser in your system settings, then tap Voice again.";
  }
  if (reason === "COULD_NOT_START") {
    return "Could not start your microphone. Check that no other app is using it and that the mic is not muted, then try again.";
  }
  return "Microphone access is blocked. Click the lock or mic icon in the browser address bar, allow the microphone for this site, then tap Voice again.";
}

function voiceErrorMessage(err: unknown): string {
  if (err instanceof api.ApiError) return err.message;
  const e = err as { code?: string | number; message?: string; name?: string } | null;
  const code = String(e?.code ?? "");
  const raw = String(e?.message ?? "");

  if (["1601", "1602", "1603", "1102", "1103"].includes(code)) return micBlockedMessage();
  if (/permission|microphone|media|device/i.test(`${e?.name ?? ""} ${raw}`)) {
    return micBlockedMessage(/denied/i.test(raw) ? "DENIED" : undefined);
  }
  if (code === "0010") {
    return "This browser cannot join voice. Try a current version of Chrome, Edge, Safari, or Firefox.";
  }
  if (["0004", "0011", "0012", "0014"].includes(code) || /network|token|connection|ice/i.test(raw)) {
    return `Could not connect to voice (${code || e?.name || "network"}). Check your connection and try again.`;
  }
  const detail = raw ? ` (${raw})` : code ? ` (code ${code})` : "";
  return `Could not start the voice table${detail}. Test your microphone and try again.`;
}

async function dispose(client: Client | null) {
  clearPoll();
  attempt++;
  joining = false;
  if (meeting === client) meeting = null;
  setVoiceDuck(false);
  if (client) {
    try {
      await client.leave();
    } catch {
      // The call may already be closed.
    }
  }
}

function wireEvents(client: Client, myAttempt: number) {
  const onUpdate = () => {
    if (client === meeting && myAttempt === attempt) refresh();
  };

  client.self.on("audioUpdate", onUpdate);
  client.self.on("roomJoined", onUpdate);

  client.self.on("roomLeft", ({ state }) => {
    if (client !== meeting || myAttempt !== attempt) return;
    const unexpected = state !== "left";
    const room = useVoiceRoom.getState().joinedRoom;
    void dispose(client);
    useVoiceRoom.setState({
      status: unexpected ? "error" : "idle",
      error: unexpected ? "Voice disconnected. Tap Voice to rejoin." : "",
      muted: false,
      participants: [],
      needsAudioUnlock: false,
      joinedRoom: unexpected ? room : "",
      panelOpen: false,
    });
  });

  client.self.on("autoplayError", (error?: unknown) => {
    if (client !== meeting || myAttempt !== attempt) return;
    // A new remote track replaces the audio stream and aborts the previous
    // play() call. The SDK calls play() again for the new track, so this is
    // not a blocked-autoplay problem and must not raise the unlock prompt.
    const e = error as { name?: string; message?: string } | null;
    if (e?.name === "AbortError" || /interrupted by a new load/i.test(e?.message || "")) return;
    autoplayErrors++;
    useVoiceRoom.setState({ needsAudioUnlock: true });
  });

  client.self.on("mediaPermissionError", (payload) => {
    if (client !== meeting || myAttempt !== attempt || payload.kind !== "audio") return;
    const room = useVoiceRoom.getState().joinedRoom;
    const message = micBlockedMessage(payload.message);
    void dispose(client);
    useVoiceRoom.setState({
      status: "error",
      error: message,
      muted: false,
      participants: [],
      needsAudioUnlock: false,
      joinedRoom: room,
      panelOpen: false,
    });
  });

  const joined = client.participants.joined;
  joined.on("participantJoined", onUpdate);
  joined.on("participantLeft", onUpdate);
  joined.on("participantsUpdate", onUpdate);
  joined.on("participantsCleared", onUpdate);
  joined.on("audioUpdate", onUpdate);
}

export const useVoiceRoom = create<VoiceState>((set, get) => ({
  status: "idle",
  muted: false,
  participants: [],
  error: "",
  needsAudioUnlock: false,
  joinedRoom: "",
  panelOpen: false,

  join: async (roomCode) => {
    const code = roomCode.trim().toUpperCase();
    if (!code || joining) return;

    const current = get();
    if (meeting && current.status === "live" && current.joinedRoom === code) return;

    const myAttempt = ++attempt;
    joining = true;
    const previous = meeting;
    meeting = null;
    clearPoll();
    setVoiceDuck(false);
    if (previous) previous.leave().catch(() => {});

    set({
      status: "joining",
      muted: false,
      participants: [],
      error: "",
      needsAudioUnlock: false,
      joinedRoom: code,
      panelOpen: false,
    });

    let clientRef: Client | null = null;
    try {
      const { token } = await api.getVoiceToken(code);
      if (myAttempt !== attempt) return;

      // Load the SDK only when a player joins voice, so the landing screen and
      // solo games never download the media stack.
      const { default: RealtimeKit } = await import("@cloudflare/realtimekit");
      if (myAttempt !== attempt) return;

      const client = await RealtimeKit.init({
        authToken: token,
        defaults: {
          audio: true,
          video: false,
          mediaConfiguration: {
            audio: {
              echoCancellation: true,
              // Spelling matches the RealtimeKit SDK option name.
              noiseSupression: true,
              autoGainControl: true,
            },
          },
        },
        // Core SDK needs this module to play remote participants' audio.
        modules: { experimentalAudioPlayback: true },
      });

      if (myAttempt !== attempt) {
        client.leave().catch(() => {});
        return;
      }

      clientRef = client;
      meeting = client;
      wireEvents(client, myAttempt);

      await client.join();
      if (myAttempt !== attempt || meeting !== client) {
        client.leave().catch(() => {});
        return;
      }

      // The join tap is a user gesture, so this is the best moment to unlock
      // playback for the single audio element that carries remote voices.
      try {
        await client.self.playAudio();
      } catch {
        set({ needsAudioUnlock: true });
      }

      joining = false;
      refresh(true);
      pollTimer = setInterval(() => refresh(), 500);
    } catch (err) {
      if (myAttempt !== attempt) return;
      await dispose(clientRef);
      set({
        status: "error",
        error: voiceErrorMessage(err),
        muted: false,
        participants: [],
        needsAudioUnlock: false,
      });
    }
  },

  leave: () => {
    const client = meeting;
    clearPoll();
    attempt++;
    joining = false;
    meeting = null;
    setVoiceDuck(false);
    set({
      status: "idle",
      muted: false,
      participants: [],
      error: "",
      needsAudioUnlock: false,
      joinedRoom: "",
      panelOpen: false,
    });
    if (client) client.leave().catch(() => {});
  },

  toggleMute: async () => {
    const client = meeting;
    if (!client) return;
    try {
      if (client.self.audioEnabled) await client.self.disableAudio();
      else await client.self.enableAudio();
      set({ error: "" });
      refresh();
    } catch (err) {
      set({ error: voiceErrorMessage(err) });
      refresh();
    }
  },

  unlockAudio: async () => {
    const client = meeting;
    if (!client) return;
    const before = autoplayErrors;
    try {
      await client.self.playAudio();
      // The SDK reports a blocked play() through the autoplayError event, not
      // a rejected promise. Give that event a moment to fire before we decide
      // whether the tap actually unlocked sound.
      await new Promise((resolve) => setTimeout(resolve, 250));
      set({ needsAudioUnlock: client === meeting && autoplayErrors !== before });
    } catch {
      set({ needsAudioUnlock: true });
    }
  },

  setPanelOpen: (open) => set({ panelOpen: open }),
}));
