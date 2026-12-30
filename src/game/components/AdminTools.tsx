import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Link } from "@tanstack/react-router";
import { Check, Loader2, Pencil, Plus, Search, ShieldCheck, Trash2, X } from "lucide-react";
import { useAuth } from "../state/auth-store";
import { useGame } from "../state/store";
import { apiCategoryToCategory } from "../lib/types";
import * as api from "../lib/api";
import type { ApiStatementCard, ApiCategory, Category } from "../lib/types";
import { sfx } from "../audio/sound";

/**
 * Admin tooling that lives inside the game rather than only at /admin.
 *
 * The point is to fix a bad card the moment it shows up: an admin can open
 * this mid-lobby, mid-round or on the reveal screen, correct the statement,
 * the correct mapping, the clue or the friction note, and save it straight to
 * the deck. Saves apply to the next time that card is drawn.
 */
export function AdminTools() {
  const user = useAuth((s) => s.user);
  const deckId = useGame((s) => s.deckId);
  const storeCategories = useGame((s) => s.categories);
  const [open, setOpen] = useState(false);

  if (!user || user.role !== "admin") return null;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          sfx.click();
          setOpen(true);
        }}
        title="Admin: edit questions"
        aria-label="Admin: edit questions"
        className="glass-panel grid h-9 w-9 place-items-center rounded-full text-primary transition-colors hover:bg-[#fff1a8]"
      >
        <ShieldCheck className="h-4 w-4" />
      </button>
      <AdminPanel
        open={open}
        onClose={() => setOpen(false)}
        deckId={deckId}
        initialCategories={storeCategories}
      />
    </>
  );
}

function AdminPanel({
  open,
  onClose,
  deckId,
  initialCategories,
}: {
  open: boolean;
  onClose: () => void;
  deckId: string;
  initialCategories: Category[];
}) {
  const [cards, setCards] = useState<ApiStatementCard[]>([]);
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [editing, setEditing] = useState<Partial<ApiStatementCard> | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([
      api.getCategories().then((c) => { if (!cancelled) setCategories(c) }),
      deckId ? api.getDeck(deckId).then((d) => { if (!cancelled) setCards(d.cards || []) }) : Promise.resolve(),
    ])
      .catch(() => { if (!cancelled) setStatus("Could not load deck. Check your connection.") })
      .finally(() => { if (!cancelled) setLoading(false) });
    return () => { cancelled = true };
  }, [open, deckId]);

  const categoryOptions = useMemo(() => {
    if (categories.length) return categories;
    return initialCategories.map((c) => ({
      id: c.id,
      name: c.name,
      short_code: c.shortCode,
      color_hex: c.color,
      definition: c.definition,
      created_at: 0,
    })) as ApiCategory[];
  }, [categories, initialCategories]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return cards;
    return cards.filter((c) =>
      `${c.statement_text} ${c.friction_explanation || ""}`.toLowerCase().includes(q)
    );
  }, [cards, query]);

  async function saveCard(card: Partial<ApiStatementCard>) {
    if (!deckId) return;
    setStatus("");

    // Only the fields the editor owns — a full card carries nulls and readonly
    // columns the API validates against.
    const payload = {
      statement_text: card.statement_text ?? "",
      correct_category_id: card.correct_category_id || categoryOptions[0]?.id || "",
      friction_explanation: card.friction_explanation ?? "",
      clue_type: (card.clue_type || "none") as ApiStatementCard["clue_type"],
      clue_content: card.clue_content ?? "",
      difficulty: (card.difficulty || "medium") as ApiStatementCard["difficulty"],
      ...(card.statement_image_url ? { statement_image_url: card.statement_image_url } : {}),
      ...(card.statement_video_url ? { statement_video_url: card.statement_video_url } : {}),
      ...(card.flip_principle ? { flip_principle: card.flip_principle } : {}),
      ...(card.flip_explanation != null ? { flip_explanation: card.flip_explanation } : {}),
      ...(card.audience ? { audience: card.audience } : {}),
      ...(card.challenge_type ? { challenge_type: card.challenge_type } : {}),
    };

    try {
      if (card.id) {
        setSavingId(card.id);
        const updated = await api.updateCard(deckId, card.id, payload);
        setCards((cs) => cs.map((c) => (c.id === updated.id ? updated : c)));
        setStatus("Question updated.");
      } else {
        setSavingId("new");
        const created = await api.createCard(deckId, payload);
        setCards((cs) => [...cs, created]);
        setStatus("Question added to the deck.");
      }
      sfx.correct();
      setEditing(null);
      setCreating(false);
    } catch (e: any) {
      setStatus(typeof e?.message === "string" && e.message ? e.message : "Save failed. Check the fields and try again.");
      sfx.wrong();
    } finally {
      setSavingId(null);
    }
  }

  async function removeCard(id: string) {
    if (!deckId) return;
    try {
      await api.deleteCard(deckId, id);
      setCards((cs) => cs.filter((c) => c.id !== id));
      setStatus("Question removed from play.");
    } catch (e: any) {
      setStatus(e?.message || "Delete failed");
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[60] flex justify-end"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
          <motion.aside
            initial={{ x: 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 40, opacity: 0 }}
            transition={{ duration: 0.32, ease: [0.2, 0.9, 0.3, 1] }}
            className="panel relative m-0 flex h-full w-full max-w-xl flex-col overflow-hidden rounded-none md:m-4 md:h-[calc(100%-2rem)] md:rounded-3xl"
          >
            <header className="flex items-start justify-between gap-3 border-b border-white/10 p-5">
              <div>
                <div className="eyebrow flex items-center gap-1.5 text-primary">
                  <ShieldCheck className="h-3.5 w-3.5" /> Admin
                </div>
                <h2 className="mt-1 font-display text-[1.6rem] font-bold leading-tight">Edit the questions</h2>
                <p className="mt-1 text-xs font-medium leading-relaxed text-muted-foreground">
                  Fix a statement, its answer or its clue. Changes apply the next time the card is drawn.
                </p>
              </div>
              <button
                onClick={onClose}
                aria-label="Close admin"
                className="rounded-full border p-1.5 text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            {!deckId ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
                <p className="text-sm text-muted-foreground">
                  You are not in a room, so there is no deck loaded. Use the full admin panel to manage decks.
                </p>
                <Link
                  to="/admin"
                  className="rounded-full bg-primary-gradient px-5 py-2.5 text-sm font-bold text-primary-foreground"
                >
                  Open admin panel
                </Link>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2 p-4">
                  <div className="flex flex-1 items-center gap-2 rounded-full border bg-background/40 px-3 py-2">
                    <Search className="h-4 w-4 text-muted-foreground" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search this deck"
                      className="w-full bg-transparent text-sm outline-none"
                    />
                  </div>
                  <button
                    onClick={() => { setCreating(true); setEditing({ statement_text: "", correct_category_id: categoryOptions[0]?.id, difficulty: "medium", clue_type: "none", clue_content: "" }) }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-primary-gradient px-3.5 py-2 text-xs font-bold text-primary-foreground"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add
                  </button>
                </div>

                {status && (
                  <div className="mx-4 mb-2 rounded-xl border border-primary/25 bg-primary/10 px-3 py-2 text-xs text-primary">
                    {status}
                  </div>
                )}

                <div className="flex-1 overflow-y-auto px-4 pb-4">
                  {loading ? (
                    <div className="grid place-items-center py-16">
                      <Loader2 className="h-5 w-5 animate-spin text-primary" />
                    </div>
                  ) : filtered.length === 0 ? (
                    <p className="py-16 text-center text-sm text-muted-foreground">No questions match.</p>
                  ) : (
                    <ul className="space-y-2">
                      {filtered.map((card) => {
                        const answer = categoryOptions.find((c) => c.id === card.correct_category_id);
                        return (
                          <li key={card.id} className="panel-flat p-3">
                            <div className="flex items-start gap-3">
                              <div className="min-w-0 flex-1">
                                <p className="line-clamp-2 text-sm">
                                  {card.statement_text || <span className="text-muted-foreground">Image card (no text)</span>}
                                </p>
                                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] uppercase tracking-widest">
                                  <span
                                    className="rounded-full px-2 py-0.5"
                                    style={{
                                      background: `${answer?.color_hex ?? "#A2C22E"}22`,
                                      color: answer?.color_hex ?? "#A2C22E",
                                    }}
                                  >
                                    {answer ? `${answer.short_code ? answer.short_code + " · " : ""}${answer.name}` : "Unassigned"}
                                  </span>
                                  <span className="text-muted-foreground">{card.clue_type === "none" ? "no clue" : `${card.clue_type} clue`}</span>
                                  <span className="text-muted-foreground">{card.difficulty}</span>
                                  <span className="text-muted-foreground">
                                    {card.audience === "solo" ? "solo only" : card.audience === "group" ? "group only" : "solo + group"}
                                  </span>
                                  {card.challenge_type && card.challenge_type !== "auto" && (
                                    <span className="text-muted-foreground">{card.challenge_type.toUpperCase()} only</span>
                                  )}
                                </div>
                              </div>
                              <div className="flex shrink-0 gap-1">
                                <button
                                  onClick={() => { setCreating(false); setEditing(card) }}
                                  className="rounded-full border p-1.5 text-muted-foreground hover:text-foreground"
                                  aria-label="Edit question"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => removeCard(card.id)}
                                  className="rounded-full border p-1.5 text-muted-foreground hover:text-destructive"
                                  aria-label="Remove question"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                <footer className="border-t border-white/10 p-4">
                  <Link
                    to="/admin"
                    className="text-xs text-muted-foreground underline decoration-dotted hover:text-primary"
                  >
                    Open the full admin panel (decks, categories, tutorial, bulk upload)
                  </Link>
                </footer>
              </>
            )}

            <AnimatePresence>
              {editing && (
                <QuestionForm
                  card={editing}
                  categories={categoryOptions}
                  isNew={creating}
                  saving={savingId === (editing.id ?? "new")}
                  onCancel={() => { setEditing(null); setCreating(false) }}
                  onSave={saveCard}
                />
              )}
            </AnimatePresence>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function QuestionForm({
  card,
  categories,
  isNew,
  saving,
  onCancel,
  onSave,
}: {
  card: Partial<ApiStatementCard>;
  categories: ApiCategory[];
  isNew: boolean;
  saving: boolean;
  onCancel: () => void;
  onSave: (card: Partial<ApiStatementCard>) => void;
}) {
  const [draft, setDraft] = useState<Partial<ApiStatementCard>>(card);
  const needsText = !draft.statement_image_url;

  return (
    <motion.div
      initial={{ y: 30, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 30, opacity: 0 }}
      className="absolute inset-x-0 bottom-0 z-10 max-h-[80%] overflow-y-auto border-t border-white/10 bg-card/95 p-5 backdrop-blur-xl"
    >
      <div className="mb-4 flex items-center justify-between">
        <h3 className="font-display text-xl font-bold">{isNew ? "New question" : "Edit question"}</h3>
        <button onClick={onCancel} className="rounded-full border p-1.5 text-muted-foreground hover:text-foreground">
          <X className="h-4 w-4" />
        </button>
      </div>

      <label className="eyebrow">Statement</label>
      <textarea
        value={draft.statement_text || ""}
        onChange={(e) => setDraft({ ...draft, statement_text: e.target.value })}
        rows={3}
        placeholder={needsText ? "The statement players analyse" : "Optional caption under the image"}
        className="mt-1 w-full resize-none rounded-2xl border bg-background/50 p-3 text-sm outline-none focus:border-primary"
      />

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <label className="eyebrow">Correct mapping</label>
          <select
            value={draft.correct_category_id || ""}
            onChange={(e) => setDraft({ ...draft, correct_category_id: e.target.value })}
            className="mt-1 w-full rounded-xl border bg-background/50 p-2.5 text-sm outline-none focus:border-primary"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.short_code ? `${c.short_code} · ${c.name}` : c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="eyebrow">Difficulty</label>
          <div className="mt-1 flex gap-1.5">
            {(["easy", "medium", "hard"] as const).map((d) => (
              <button
                key={d}
                onClick={() => setDraft({ ...draft, difficulty: d })}
                className={`flex-1 rounded-xl border py-2 text-[11px] font-semibold uppercase tracking-widest transition ${
                  (draft.difficulty || "medium") === d ? "border-primary bg-primary/15 text-primary" : "text-muted-foreground"
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </div>
      </div>

      <label className="eyebrow mt-4 block">Friction explanation</label>
      <textarea
        value={draft.friction_explanation || ""}
        onChange={(e) => setDraft({ ...draft, friction_explanation: e.target.value })}
        rows={2}
        placeholder="Shown on the reveal screen to explain the pattern"
        className="mt-1 w-full resize-none rounded-2xl border bg-background/50 p-3 text-sm outline-none focus:border-primary"
      />

      <label className="eyebrow mt-4 block">Seer clue</label>
      <div className="mt-1 flex gap-1.5">
        {(["none", "text", "image"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setDraft({ ...draft, clue_type: t, clue_content: t === "none" ? "" : draft.clue_content })}
            className={`flex-1 rounded-xl border py-2 text-[11px] font-semibold uppercase tracking-widest transition ${
              (draft.clue_type || "none") === t ? "border-primary bg-primary/15 text-primary" : "text-muted-foreground"
            }`}
          >
            {t}
          </button>
        ))}
      </div>
      {draft.clue_type === "text" && (
        <textarea
          value={draft.clue_content || ""}
          onChange={(e) => setDraft({ ...draft, clue_content: e.target.value })}
          rows={2}
          placeholder="Private text only the Seer sees this round"
          className="mt-2 w-full resize-none rounded-2xl border bg-background/50 p-3 text-sm outline-none focus:border-primary"
        />
      )}
      {draft.clue_type === "image" && (
        <p className="mt-2 rounded-xl border border-amber-400/30 bg-amber-400/10 p-2.5 text-[11px] text-amber-300">
          Image clues are uploaded from the full admin panel. This quick editor only edits text clues.
        </p>
      )}

      <div className="mt-5 flex justify-end gap-2">
        <button onClick={onCancel} className="rounded-full border px-4 py-2 text-sm">
          Cancel
        </button>
        <button
          onClick={() => onSave(draft)}
          disabled={saving || (needsText && !(draft.statement_text || "").trim()) || !draft.correct_category_id}
          className="inline-flex items-center gap-1.5 rounded-full bg-primary-gradient px-5 py-2 text-sm font-bold text-primary-foreground disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          {isNew ? "Add question" : "Save changes"}
        </button>
      </div>
    </motion.div>
  );
}
