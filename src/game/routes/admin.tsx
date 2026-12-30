import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect, useRef } from "react";
import { ArrowLeft, Plus, Trash2, Pencil, Loader2, Image, Type, X, Upload, Check, Video, ExternalLink, Images, Wand2, Sparkles, Search, ShieldCheck, ShieldOff } from "lucide-react";
import * as api from "../lib/api";
import { useAuth } from "../state/auth-store";
import type { ApiCategory, ApiDeck, ApiStatementCard, ApiPendingCard, ApiGeneratedCard, ApiUser } from "../lib/types";
import { FLIP_PRINCIPLES, flipPrincipleForCategory } from "../lib/facts";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "REL·FI Admin: Deck management" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Admin,
});

function Admin() {
  const user = useAuth((s) => s.user);
  const initialized = useAuth((s) => s.initialized);
  const loadSession = useAuth((s) => s.loadSession);
  const [tab, setTab] = useState<"categories" | "decks" | "cards" | "team" | "tutorial">("categories");
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [decks, setDecks] = useState<ApiDeck[]>([]);
  const [selectedDeckId, setSelectedDeckId] = useState<string>("");
  const [cards, setCards] = useState<ApiStatementCard[]>([]);
  const [pendingCards, setPendingCards] = useState<ApiPendingCard[]>([]);
  const [uploading, setUploading] = useState(false);
  const [convertingPendingId, setConvertingPendingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [editingCard, setEditingCard] = useState<Partial<ApiStatementCard> | null>(null);
  const [editingCategory, setEditingCategory] = useState<Partial<ApiCategory> | null>(null);
  const [editingDeck, setEditingDeck] = useState<(Partial<ApiDeck> & { category_ids?: string[] }) | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const bulkFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { loadSession() }, [loadSession])

  useEffect(() => {
    if (!user || user.role !== 'admin') { setLoading(false); return }
    Promise.all([
      api.getCategories().then(setCategories).catch(() => {}),
      api.getDecks().then(setDecks).catch(() => {}),
    ]).then(() => setLoading(false))
  }, [user])

  useEffect(() => {
    if (selectedDeckId) {
      api.getDeck(selectedDeckId).then((d) => setCards(d.cards || [])).catch(() => {})
      api.getPendingCards(selectedDeckId).then(setPendingCards).catch(() => setPendingCards([]))
    } else {
      setCards([])
      setPendingCards([])
    }
  }, [selectedDeckId])

  if (!initialized || loading) {
    return (
      <div className="relfi-root flex min-h-screen items-center justify-center bg-hero">
        <div className="panel flex items-center gap-3 rounded-full px-6 py-4">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
          <span className="text-sm font-bold text-ink">Loading admin…</span>
        </div>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="relfi-root flex min-h-screen items-center justify-center bg-hero px-4">
        <div className="panel max-w-sm rounded-3xl p-8 text-center">
          <div className="eyebrow text-primary">Admin</div>
          <h1 className="mt-2 font-display text-2xl">Sign in first</h1>
          <p className="mt-2 text-sm font-semibold text-muted-foreground">
            Use an admin account to open the deck manager.
          </p>
          <Link
            to="/"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-primary-gradient px-6 py-3 font-display text-sm uppercase tracking-[0.06em] text-primary-foreground"
          >
            <ArrowLeft className="h-4 w-4" /> Back to game
          </Link>
        </div>
      </div>
    )
  }

  if (user.role !== 'admin') {
    return (
      <div className="relfi-root flex min-h-screen items-center justify-center bg-hero px-4">
        <div className="panel max-w-sm rounded-3xl p-8 text-center">
          <div className="eyebrow text-primary">Admin</div>
          <h1 className="mt-2 font-display text-2xl">Admin access required</h1>
          <p className="mt-2 text-sm font-semibold text-muted-foreground">
            This account cannot open the deck manager.
          </p>
          <Link
            to="/"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-primary-gradient px-6 py-3 font-display text-sm uppercase tracking-[0.06em] text-primary-foreground"
          >
            <ArrowLeft className="h-4 w-4" /> Back to game
          </Link>
        </div>
      </div>
    )
  }

  async function saveCard(payload: Partial<ApiStatementCard>) {
    if (!selectedDeckId) throw new Error("Choose a deck first.")
    if (convertingPendingId) {
      const created = await api.convertPendingCard(selectedDeckId, convertingPendingId, payload as any)
      setCards((cs) => [...cs, created])
      setPendingCards((ps) => ps.filter((p) => p.id !== convertingPendingId))
      setConvertingPendingId(null)
      setEditingCard(null)
      return
    }
    if (editingCard?.id) {
      const updated = await api.updateCard(selectedDeckId, editingCard.id, {
        ...payload,
        statement_image_url: payload.statement_image_url || null,
        statement_video_url: payload.statement_video_url || null,
      } as any)
      setCards((cs) => cs.map((c) => c.id === updated.id ? updated : c))
    } else {
      const created = await api.createCard(selectedDeckId, payload as any)
      setCards((cs) => [...cs, created])
    }
    setEditingCard(null)
  }

  async function deleteCard(cardId: string) {
    if (!selectedDeckId) return
    try {
      await api.deleteCard(selectedDeckId, cardId)
      setCards((cs) => cs.filter((c) => c.id !== cardId))
    } catch (e: any) {
      alert(e.message)
    }
  }

  async function handleBulkImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files
    if (!files || files.length === 0 || !selectedDeckId) return
    setUploading(true)
    try {
      const result = await api.uploadBulkStatementImages(selectedDeckId, Array.from(files))
      setPendingCards((ps) => [...result.cards, ...ps])
      alert(`${result.imported} statement image${result.imported === 1 ? '' : 's'} uploaded. Click "Set up" on each to assign its answer and clue.`)
    } catch (e: any) {
      alert(e.message || 'Upload failed')
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  async function deletePendingCard(pendingId: string) {
    if (!selectedDeckId) return
    try {
      await api.deletePendingCard(selectedDeckId, pendingId)
      setPendingCards((ps) => ps.filter((p) => p.id !== pendingId))
    } catch (e: any) {
      alert(e.message)
    }
  }

  function setUpPendingCard(p: ApiPendingCard) {
    setConvertingPendingId(p.id)
    setEditingCard({
      statement_image_url: p.statement_image_url,
      statement_text: '',
      correct_category_id: categories[0]?.id || '',
      clue_variant: 'none',
      clue_type: 'none',
      clue_content: '',
      difficulty: 'medium',
      audience: 'both',
      challenge_type: 'auto',
    })
  }

  async function saveCategory() {
    if (!editingCategory) return
    try {
      if (editingCategory.id) {
        const updated = await api.updateCategory(editingCategory.id, editingCategory)
        setCategories((cs) => cs.map((c) => c.id === updated.id ? updated : c))
      } else {
        const created = await api.createCategory(editingCategory as any)
        setCategories((cs) => [...cs, created])
      }
      setEditingCategory(null)
    } catch (e: any) {
      alert(e.message)
    }
  }

  async function deleteCategory(id: string) {
    try {
      await api.deleteCategory(id)
      setCategories((cs) => cs.filter((c) => c.id !== id))
    } catch (e: any) {
      alert(e.message)
    }
  }

  async function openDeckEditor(d: Partial<ApiDeck>) {
    let ids: string[] = []
    if (d.id) {
      try {
        const detail = await api.getDeck(d.id)
        ids = (detail.categories || []).map((c) => c.id)
      } catch {
        ids = []
      }
    }
    setEditingDeck({ ...d, category_ids: ids })
  }

  async function saveDeck() {
    if (!editingDeck) return
    try {
      const payload = {
        title: editingDeck.title || "",
        description: editingDeck.description || "",
        category_ids: editingDeck.category_ids || [],
      }
      if (editingDeck.id) {
        const updated = await api.updateDeck(editingDeck.id, payload)
        setDecks((ds) => ds.map((d) => d.id === updated.id ? updated : d))
      } else {
        const created = await api.createDeck(payload)
        setDecks((ds) => [...ds, created])
      }
      setEditingDeck(null)
    } catch (e: any) {
      alert(e.message)
    }
  }

  async function publishDeck(deckId: string) {
    try {
      await api.publishDeck(deckId)
      setDecks((ds) => ds.map((d) => d.id === deckId ? { ...d, is_published: 1 } : d))
    } catch (e: any) {
      alert(e.message)
    }
  }

  const selectedDeck = decks.find((d) => d.id === selectedDeckId)

  return (
    <div className="relfi-root min-h-screen bg-hero text-ink">
      <header className="border-b-2 border-ink bg-sun/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <Link
              to="/"
              className="inline-flex shrink-0 items-center gap-2 rounded-full border-2 border-ink bg-white px-3.5 py-2 font-label text-[10px] uppercase tracking-[0.08em] text-ink shadow-[0_2px_0_#101012] transition-colors hover:bg-[#fff1a8] active:translate-y-[2px] active:shadow-none"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Back to game</span><span className="sm:hidden">Back</span>
            </Link>
            <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
              <span className="wordmark text-2xl">REL·FI</span>
              <span className="font-label text-[10px] uppercase tracking-[0.14em] text-ink/70">Admin</span>
            </div>
          </div>
          <div className="shrink-0 font-label text-[10px] uppercase tracking-[0.08em] text-ink/65">
            {user.display_name}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-6 flex flex-wrap gap-2">
          {(["categories", "decks", "cards", "team", "tutorial"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`rounded-full border-2 border-ink px-4 py-2 font-label text-[10px] uppercase leading-none tracking-[0.08em] transition-colors ${
                tab === t
                  ? "bg-primary text-white shadow-[0_2px_0_#101012]"
                  : "bg-white text-ink/70 hover:bg-[#fff1a8] hover:text-ink"
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {tab === "categories" && (
          <div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="font-display text-[1.5rem] font-bold">Categories ({categories.length})</div>
              <button
                onClick={() => setEditingCategory({ name: '', color_hex: '#A2C22E', short_code: '', icon_key: '', definition: '' })}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary-gradient px-4 py-2 text-xs font-bold text-primary-foreground sm:text-sm"
              >
                <Plus className="h-4 w-4" /> New category
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {categories.map((c) => (
                <div key={c.id} className="flex min-w-0 items-center gap-3 rounded-2xl border-2 border-ink bg-white p-3 shadow-[0_2px_0_#101012] sm:p-4">
                  <div className="h-10 w-10 shrink-0 rounded-full border-2 border-ink" style={{ background: c.color_hex }} />
                  <div className="flex-1 min-w-0">
                    <div className="break-words font-display text-[17px] font-bold leading-snug">{c.name} {c.short_code && <span className="font-label text-[10px] font-bold text-ink/55">({c.short_code})</span>}</div>
                    <div className="truncate text-xs font-medium text-muted-foreground">{c.definition}</div>
                  </div>
                  <div className="flex gap-1">
                    <button onClick={() => setEditingCategory(c)} className="p-1 text-muted-foreground hover:text-foreground">
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button onClick={() => deleteCategory(c.id)} className="p-1 text-muted-foreground hover:text-destructive">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "decks" && (
          <div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="font-display text-[1.5rem] font-bold">Decks ({decks.length})</div>
              <button
                onClick={() => setEditingDeck({ title: '', description: '', category_ids: [] })}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary-gradient px-4 py-2 text-xs font-bold text-primary-foreground sm:text-sm"
              >
                <Plus className="h-4 w-4" /> New deck
              </button>
            </div>
            <div className="space-y-3">
              {decks.map((d) => (
                <div
                  key={d.id}
                  className={`rounded-2xl border bg-card p-4 cursor-pointer transition ${selectedDeckId === d.id ? 'border-primary' : 'hover:bg-card/80'}`}
                  onClick={() => { setSelectedDeckId(d.id); setTab('cards') }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 basis-48">
                      <div className="break-words font-display text-lg font-bold">{d.title}</div>
                      {d.description && <p className="break-words text-sm font-normal text-muted-foreground">{d.description}</p>}
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2 sm:gap-3">
                      <div className="text-xs font-medium text-muted-foreground">{d.card_count || 0} cards</div>
                      {!d.is_published ? (
                        <button
                          onClick={(e) => { e.stopPropagation(); publishDeck(d.id) }}
                          className="rounded-full border px-3 py-1 text-xs font-semibold hover:bg-card"
                        >
                          Publish
                        </button>
                      ) : (
                        <span className="rounded-full bg-primary/20 px-3 py-1 text-xs font-semibold text-primary">Published</span>
                      )}
                      <button onClick={(e) => { e.stopPropagation(); void openDeckEditor(d) }} aria-label="Edit deck" className="p-1 text-muted-foreground hover:text-foreground">
                        <Pencil className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "cards" && (
          <div>
            <div className="mb-4 flex flex-wrap items-center gap-2 sm:gap-3">
              <select
                value={selectedDeckId}
                onChange={(e) => setSelectedDeckId(e.target.value)}
                className="min-w-0 max-w-full flex-1 rounded-xl border bg-background/50 px-3 py-2 text-sm font-medium sm:max-w-xs sm:flex-none sm:px-4"
              >
                <option value="">Select a deck...</option>
                {decks.map((d) => (
                  <option key={d.id} value={d.id}>{d.title}</option>
                ))}
              </select>
              {selectedDeck && (
                <div className="shrink-0 text-xs font-medium text-muted-foreground">{cards.length} cards</div>
              )}
              {selectedDeckId && (
                <div className="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
                  <button
                    onClick={() => setAiOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-2 text-xs font-bold text-primary hover:bg-primary/20 sm:px-4 sm:text-sm"
                    title="Write statements with AI"
                  >
                    <Sparkles className="h-4 w-4" />
                    AI generate
                  </button>
                  <button
                    onClick={() => bulkFileInputRef.current?.click()}
                    disabled={uploading}
                    className="inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-bold text-foreground hover:bg-card disabled:opacity-50 sm:px-4 sm:text-sm"
                    title="Upload statement images in bulk"
                  >
                    {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Images className="h-4 w-4" />}
                    Upload image cards
                  </button>
                  <input
                    ref={bulkFileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={handleBulkImageUpload}
                  />
                  <button
                    onClick={() => setEditingCard({ statement_text: '', statement_image_url: '', correct_category_id: categories[0]?.id, clue_variant: 'none', clue_type: 'none', clue_content: '', difficulty: 'medium', audience: 'both', challenge_type: 'auto' })}
                    className="inline-flex items-center gap-1.5 rounded-full bg-primary-gradient px-3 py-2 text-xs font-bold text-primary-foreground sm:px-4 sm:text-sm"
                  >
                    <Plus className="h-4 w-4" /> New card
                  </button>
                </div>
              )}
            </div>

            {selectedDeckId && pendingCards.length > 0 && (
              <div className="mb-6 rounded-3xl border border-amber-400/30 bg-amber-500/5 p-5">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2 font-display text-lg font-bold text-amber-300">
                    <Wand2 className="h-4 w-4" />
                    Pending image cards ({pendingCards.length}). Assign answer and clue
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  {pendingCards.map((p) => (
                    <div key={p.id} className="overflow-hidden rounded-2xl border bg-card">
                      <div className="aspect-[4/5] w-full bg-muted/30">
                        <img src={p.statement_image_url} alt={p.filename || 'pending card'} className="h-full w-full object-cover" />
                      </div>
                      <div className="flex items-center justify-between p-2">
                        <span className="truncate pr-1 text-xs text-muted-foreground">{p.filename || 'image'}</span>
                        <div className="flex shrink-0 gap-1">
                          <button
                            onClick={() => setUpPendingCard(p)}
                            className="rounded-full bg-primary-gradient px-2.5 py-1 text-xs font-bold text-primary-foreground"
                          >
                            Set up
                          </button>
                          <button onClick={() => deletePendingCard(p.id)} className="rounded-full p-1 text-muted-foreground hover:text-destructive">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selectedDeckId && (
              <div className="max-w-full overflow-hidden rounded-3xl border bg-card">
                {cards.length === 0 ? (
                  <p className="p-6 text-center text-sm text-muted-foreground">No cards yet. Create your first card.</p>
                ) : (
                  <>
                    {/* Phone: one stacked block per card so no column is cut off. */}
                    <div className="divide-y divide-ink/10 md:hidden">
                      {cards.map((c) => {
                        const ans = categories.find((cat) => cat.id === c.correct_category_id);
                        return (
                          <div key={c.id} className="p-3.5">
                            <div className="flex items-start gap-3">
                              {c.statement_image_url && (
                                <img src={c.statement_image_url} alt="Statement" className="h-14 w-14 shrink-0 rounded-lg border object-cover" />
                              )}
                              <p className="min-w-0 flex-1 break-words text-sm font-medium leading-relaxed">
                                {c.statement_text || (
                                  <span className="text-xs uppercase tracking-[0.08em] text-muted-foreground">Image card</span>
                                )}
                              </p>
                              <div className="flex shrink-0 gap-1">
                                <button onClick={() => setEditingCard(c)} aria-label="Edit card" className="rounded-full p-1.5 text-muted-foreground hover:bg-[#fff6d6] hover:text-foreground">
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button onClick={() => deleteCard(c.id)} aria-label="Delete card" className="rounded-full p-1.5 text-muted-foreground hover:bg-[#ffe3e5] hover:text-destructive">
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </div>
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              {ans ? (
                                <span
                                  className="inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold"
                                  style={{
                                    background: `${ans.color_hex}22`,
                                    color: ans.color_hex,
                                    border: `1px solid ${ans.color_hex}66`,
                                  }}
                                >
                                  {ans.name}
                                </span>
                              ) : (
                                <span className="inline-flex items-center rounded-full border border-amber-400/40 bg-amber-400/10 px-2.5 py-1 text-[11px] font-semibold text-[#b87a00]">
                                  Unassigned
                                </span>
                              )}
                              <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                                {c.clue_type === 'text' ? 'Text clue' : c.clue_type === 'image' ? 'Image clue' : 'No clue'}
                              </span>
                              <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                                {c.audience === 'solo' ? 'Solo only' : c.audience === 'group' ? 'Group only' : 'Solo + group'}
                              </span>
                              <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                                {c.challenge_type === 'map' ? 'MAP only' : c.challenge_type === 'flip' ? 'FLIP only' : 'MAP + FLIP'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="hidden max-w-full overflow-x-auto md:block">
                      <table className="w-full min-w-[680px]">
                        <thead className="text-xs uppercase tracking-widest text-muted-foreground">
                          <tr>
                            <th className="p-3 text-left font-normal">Statement</th>
                            <th className="p-3 text-left font-normal">Answer</th>
                            <th className="p-3 text-left font-normal">Clue</th>
                            <th className="p-3 text-right font-normal">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {cards.map((c) => {
                            const ans = categories.find((cat) => cat.id === c.correct_category_id);
                            return (
                              <tr key={c.id} className="border-t">
                                <td className="max-w-md p-3">
                                  {c.statement_image_url ? (
                                    <div className="flex items-center gap-2">
                                      <img src={c.statement_image_url} alt="Statement" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
                                      {c.statement_text ? (
                                        <span className="truncate text-xs text-muted-foreground">{c.statement_text}</span>
                                      ) : (
                                        <span className="truncate text-xs uppercase tracking-widest text-muted-foreground">Image card</span>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="truncate">{c.statement_text}</span>
                                  )}
                                </td>
                                <td className="p-3">
                                  {ans ? (
                                    <span
                                      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
                                      style={{
                                        background: `${ans.color_hex}22`,
                                        color: ans.color_hex,
                                        border: `1px solid ${ans.color_hex}66`,
                                      }}
                                    >
                                      {ans.name}
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center rounded-full border border-amber-400/40 bg-amber-400/10 px-2.5 py-1 text-xs font-semibold text-[#b87a00]">
                                      Unassigned
                                    </span>
                                  )}
                                  <div className="mt-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                                    FLIP {c.flip_principle || '-'} · {c.audience === 'solo' ? 'Solo only' : c.audience === 'group' ? 'Group only' : 'Solo + group'}
                                    {c.challenge_type === 'map' ? ' · MAP only' : c.challenge_type === 'flip' ? ' · FLIP only' : ''}
                                  </div>
                                </td>
                                <td className="p-3 text-xs uppercase tracking-widest text-muted-foreground">
                                  {c.clue_type === 'text' ? 'Text' : c.clue_type === 'image' ? 'Image' : c.clue_variant}
                                </td>
                                <td className="p-3 text-right">
                                  <button onClick={() => setEditingCard(c)} className="mr-2 text-muted-foreground hover:text-foreground">
                                    <Pencil className="h-4 w-4" />
                                  </button>
                                  <button onClick={() => deleteCard(c.id)} className="text-muted-foreground hover:text-destructive">
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {tab === "team" && <TeamTab />}

        {tab === "tutorial" && <TutorialTab />}
      </div>

      {editingCard && (
        <CardEditorModal
          card={editingCard}
          categories={categories}
          onClose={() => setEditingCard(null)}
          onSave={saveCard}
        />
      )}

      {aiOpen && selectedDeckId && (
        <GenerateModal
          deckId={selectedDeckId}
          categories={categories}
          onClose={() => setAiOpen(false)}
          onCreated={(created) => {
            setCards((cs) => [...cs, ...created])
            setAiOpen(false)
          }}
        />
      )}

      {editingCategory && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur md:items-center">
          <div className="w-full max-w-lg rounded-t-3xl border bg-card p-6 md:rounded-3xl">
            <div className="mb-4 font-display text-xl font-bold">
              {editingCategory.id ? "Edit category" : "New category"}
            </div>
            <label className="text-xs uppercase tracking-widest text-muted-foreground">Name</label>
            <input
              value={editingCategory.name || ''}
              onChange={(e) => setEditingCategory({ ...editingCategory, name: e.target.value })}
              className="mt-1 w-full rounded-2xl border bg-background/50 p-3 outline-none focus:border-primary"
            />
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs uppercase tracking-widest text-muted-foreground">Short code</label>
                <input
                  value={editingCategory.short_code || ''}
                  onChange={(e) => setEditingCategory({ ...editingCategory, short_code: e.target.value })}
                  className="mt-1 w-full rounded-2xl border bg-background/50 p-3 outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="text-xs uppercase tracking-widest text-muted-foreground">Color</label>
                <input
                  type="color"
                  value={editingCategory.color_hex || '#A2C22E'}
                  onChange={(e) => setEditingCategory({ ...editingCategory, color_hex: e.target.value })}
                  className="mt-1 h-11 w-full rounded-2xl border bg-background/50 p-1 outline-none focus:border-primary"
                />
              </div>
            </div>
            <label className="mt-4 block text-xs uppercase tracking-widest text-muted-foreground">Definition</label>
            <textarea
              value={editingCategory.definition || ''}
              onChange={(e) => setEditingCategory({ ...editingCategory, definition: e.target.value })}
              rows={2}
              className="mt-1 w-full rounded-2xl border bg-background/50 p-3 outline-none focus:border-primary"
            />
            <div className="mt-6 flex justify-end gap-2">
              <button onClick={() => setEditingCategory(null)} className="rounded-full border px-4 py-2 text-sm">Cancel</button>
              <button onClick={saveCategory} className="rounded-full bg-primary-gradient px-4 py-2 text-sm font-bold text-primary-foreground">Save</button>
            </div>
          </div>
        </div>
      )}

      {editingDeck && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur md:items-center">
          <div className="w-full max-w-lg rounded-t-3xl border bg-card p-6 md:rounded-3xl">
            <div className="mb-4 font-display text-xl font-bold">
              {editingDeck.id ? "Edit deck" : "New deck"}
            </div>
            <label className="text-xs uppercase tracking-widest text-muted-foreground">Title</label>
            <input
              value={editingDeck.title || ''}
              onChange={(e) => setEditingDeck({ ...editingDeck, title: e.target.value })}
              className="mt-1 w-full rounded-2xl border bg-background/50 p-3 outline-none focus:border-primary"
            />
            <label className="mt-4 block text-xs uppercase tracking-widest text-muted-foreground">Description</label>
            <textarea
              value={editingDeck.description || ''}
              onChange={(e) => setEditingDeck({ ...editingDeck, description: e.target.value })}
              rows={2}
              className="mt-1 w-full rounded-2xl border bg-background/50 p-3 outline-none focus:border-primary"
            />
            <div className="mt-4">
              <div className="text-xs uppercase tracking-widest text-muted-foreground">Game mode categories (pick the answers players choose from)</div>
              <div className="mt-2 flex flex-wrap gap-2">
                {categories.map((c) => {
                  const selected = (editingDeck.category_ids || []).includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        const ids = editingDeck.category_ids || [];
                        setEditingDeck({
                          ...editingDeck,
                          category_ids: selected ? ids.filter((id) => id !== c.id) : [...ids, c.id],
                        });
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full border-2 px-3 py-1.5 text-xs font-semibold transition ${
                        selected ? "border-primary bg-[#fff1a8] text-ink" : "border-ink/20 bg-white text-ink/70 hover:bg-[#fff6d6]"
                      }`}
                    >
                      <span className="h-3 w-3 rounded-full border border-ink/40" style={{ background: c.color_hex }} />
                      {c.short_code ? `${c.short_code} · ` : ""}{c.name}
                      {selected && <Check className="h-3.5 w-3.5" />}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">
                For a new deck (for example Flip to Fact), create any new categories first on the Categories tab, then pick them here.
              </p>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button onClick={() => setEditingDeck(null)} className="rounded-full border px-4 py-2 text-sm">Cancel</button>
              <button onClick={saveDeck} className="rounded-full bg-primary-gradient px-4 py-2 text-sm font-bold text-primary-foreground">Save</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CardEditorModal({
  card,
  categories,
  onClose,
  onSave,
}: {
  card: Partial<ApiStatementCard>;
  categories: ApiCategory[];
  onClose: () => void;
  onSave: (payload: Partial<ApiStatementCard>) => Promise<void>;
}) {
  const [statementText, setStatementText] = useState(card.statement_text || "");
  const [statementImageUrl, setStatementImageUrl] = useState(card.statement_image_url || "");
  const [statementVideoUrl, setStatementVideoUrl] = useState(card.statement_video_url || "");
  const [correctCategoryId, setCorrectCategoryId] = useState(card.correct_category_id || categories[0]?.id || "");
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">(card.difficulty || "medium");
  const [friction, setFriction] = useState(card.friction_explanation || "");
  const [clueType, setClueType] = useState<"none" | "text" | "image" | "video">(card.clue_type || "none");
  const [clueContent, setClueContent] = useState(card.clue_content || "");
  const [audience, setAudience] = useState<"both" | "solo" | "group">(card.audience || "both");
  const [challengeType, setChallengeType] = useState<"auto" | "map" | "flip">(card.challenge_type || "auto");
  const [flipPrinciple, setFlipPrinciple] = useState<string>(() => {
    if (card.flip_principle) return card.flip_principle;
    const cat = categories.find((c) => c.id === (card.correct_category_id || categories[0]?.id));
    return flipPrincipleForCategory(cat?.short_code, cat?.name);
  });
  const [flipExplanation, setFlipExplanation] = useState(card.flip_explanation || "");
  const [clueUploading, setClueUploading] = useState(false);
  const [statementUploading, setStatementUploading] = useState<"" | "image" | "video">("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const statementFileInputRef = useRef<HTMLInputElement>(null);
  const [uploadNote, setUploadNote] = useState("");

  function handleClueTypeChange(type: "none" | "text" | "image" | "video") {
    setClueType(type);
    if (type === "none") setClueContent("");
    else if (type !== "text") setClueContent("");
  }

  async function handleStatementImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Image must be under 5MB.");
      return;
    }
    setStatementUploading("image");
    setUploadNote("Uploading image...");
    try {
      const result = await api.uploadStatementImage(file);
      setStatementImageUrl(result.url);
      setStatementVideoUrl("");
      setUploadNote("");
    } catch (err: any) {
      setError(err?.message || "Image upload failed.");
      setUploadNote("");
    } finally {
      setStatementUploading("");
      e.target.value = "";
    }
  }

  async function handleStatementVideoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    if (!file.type.startsWith("video/")) {
      setError("Please choose a video file (MP4, WebM or MOV).");
      return;
    }
    if (file.size > 95 * 1024 * 1024) {
      setError("Video is larger than 95MB. Compress it and try again. There is no time limit.");
      return;
    }
    setStatementUploading("video");
    setUploadNote(`Uploading video (${(file.size / (1024 * 1024)).toFixed(1)} MB)...`);
    try {
      const result = await api.uploadStatementVideo(file);
      setStatementVideoUrl(result.url);
      setStatementImageUrl("");
      setUploadNote("Video uploaded.");
    } catch (err: any) {
      setError(err?.message || "Video upload failed.");
      setUploadNote("");
    } finally {
      setStatementUploading("");
      e.target.value = "";
    }
  }

  async function handleClueImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Image must be under 5MB.");
      return;
    }
    setClueUploading(true);
    try {
      const result = await api.uploadClueImage(file);
      setClueContent(result.url);
    } catch (err: any) {
      setError(err?.message || "Clue image upload failed.");
    } finally {
      setClueUploading(false);
      e.target.value = "";
    }
  }

  async function handleClueVideoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    if (!file.type.startsWith("video/")) {
      setError("Please choose a video file.");
      return;
    }
    if (file.size > 95 * 1024 * 1024) {
      setError("Video is larger than 95MB. Compress it and try again.");
      return;
    }
    setClueUploading(true);
    try {
      const result = await api.uploadClueVideo(file);
      setClueContent(result.url);
    } catch (err: any) {
      setError(err?.message || "Clue video upload failed.");
    } finally {
      setClueUploading(false);
      e.target.value = "";
    }
  }

  async function handleSave() {
    setError("");
    if (!statementText.trim() && !statementImageUrl && !statementVideoUrl) {
      setError("Add statement text, an image or a video before saving.");
      return;
    }
    if (!correctCategoryId) {
      setError("Choose the correct category for this card.");
      return;
    }
    setSaving(true);
    try {
      await onSave({
        statement_text: statementText,
        statement_image_url: statementImageUrl || "",
        statement_video_url: statementVideoUrl || "",
        correct_category_id: correctCategoryId,
        friction_explanation: friction,
        difficulty,
        clue_type: clueType,
        clue_content: clueContent,
        flip_principle: flipPrinciple as any,
        flip_explanation: flipExplanation,
        audience,
        challenge_type: challengeType,
      });
    } catch (err: any) {
      setError(err?.message || "Could not save the card. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const busy = saving || statementUploading !== "" || clueUploading;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur md:items-center">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border bg-card p-6 md:rounded-3xl">
        <div className="mb-5 font-display text-xl font-bold">
          {card.id ? "Edit card" : "New card"}
        </div>

        <label className="text-xs uppercase tracking-widest text-muted-foreground">Statement image (optional)</label>
        <div
          onClick={() => statementFileInputRef.current?.click()}
          className={`mt-1 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-4 transition ${
            statementImageUrl ? "border-primary/30 bg-primary/5" : "border-muted-foreground/30 hover:border-primary/50 hover:bg-muted/30"
          }`}
        >
          {statementImageUrl ? (
            <div className="relative w-full">
              <img src={statementImageUrl} alt="Statement preview" className="h-auto max-h-48 w-full rounded-xl object-contain" />
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setStatementImageUrl(""); }}
                className="absolute -right-2 -top-2 rounded-full border bg-card p-1 text-muted-foreground hover:text-destructive"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 text-muted-foreground">
              {statementUploading === "image" ? (
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              ) : (
                <>
                  <Image className="h-8 w-8" />
                  <span className="text-sm font-medium">Click to upload a statement image</span>
                  <span className="text-xs">PNG, JPG, GIF, WebP (max 5MB)</span>
                </>
              )}
            </div>
          )}
        </div>
        <input ref={statementFileInputRef} type="file" accept="image/*" className="hidden" onChange={handleStatementImageUpload} />

        <label className="mt-4 block text-xs uppercase tracking-widest text-muted-foreground">Statement video (optional)</label>
        <div
          className={`mt-1 rounded-2xl border-2 border-dashed p-4 transition ${
            statementVideoUrl ? "border-primary/30 bg-primary/5" : "border-muted-foreground/30"
          }`}
        >
          {statementVideoUrl ? (
            <div className="relative w-full">
              <video src={statementVideoUrl} controls playsInline className="max-h-56 w-full rounded-xl bg-black object-contain" />
              <button
                type="button"
                onClick={() => setStatementVideoUrl("")}
                className="absolute -right-2 -top-2 rounded-full border bg-card p-1 text-muted-foreground hover:text-destructive"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => document.getElementById("card-video-input")?.click()}
              className="flex w-full flex-col items-center gap-2 text-muted-foreground"
            >
              {statementUploading === "video" ? (
                <>
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                  <span className="text-sm font-medium">{uploadNote || "Uploading video..."}</span>
                </>
              ) : (
                <>
                  <Video className="h-8 w-8" />
                  <span className="text-sm font-medium">Click to upload a statement video</span>
                  <span className="text-xs">MP4, WebM or MOV. No time limit. Max 95MB per file.</span>
                </>
              )}
            </button>
          )}
        </div>
        <input
          id="card-video-input"
          type="file"
          accept="video/mp4,video/webm,video/quicktime,video/*"
          className="hidden"
          onChange={handleStatementVideoUpload}
        />
        {statementVideoUrl && !statementUploading && (
          <div className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground">
            <span>{uploadNote || "Video attached. It plays on the statement screen."}</span>
            <button type="button" onClick={() => document.getElementById("card-video-input")?.click()} className="underline hover:text-foreground">
              Replace video
            </button>
          </div>
        )}

        <label className="mt-5 block text-xs uppercase tracking-widest text-muted-foreground">
          Statement text {statementImageUrl || statementVideoUrl ? "(optional caption)" : ""}
        </label>
        <textarea
          value={statementText}
          onChange={(e) => setStatementText(e.target.value)}
          rows={3}
          placeholder={statementImageUrl || statementVideoUrl ? "Optional caption..." : "Enter the statement..."}
          className="mt-1 w-full resize-none rounded-2xl border bg-background/50 p-3 outline-none focus:border-primary"
        />

        <label className="mt-5 block text-xs uppercase tracking-widest text-muted-foreground">Correct answer (category)</label>
        <select
          value={correctCategoryId}
          onChange={(e) => {
            setCorrectCategoryId(e.target.value);
            const cat = categories.find((c) => c.id === e.target.value);
            if (cat) setFlipPrinciple(flipPrincipleForCategory(cat.short_code, cat.name));
          }}
          className="mt-1 w-full rounded-2xl border bg-background/50 p-3 outline-none focus:border-primary"
        >
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.short_code ? `${c.short_code} · ` : ""}{c.name}</option>
          ))}
        </select>

        <label className="mt-5 block text-xs uppercase tracking-widest text-muted-foreground">Who can see this question</label>
        <div className="mt-1 grid grid-cols-3 gap-2">
          {([
            { value: "both", label: "Everyone" },
            { value: "solo", label: "Solo only" },
            { value: "group", label: "Group only" },
          ] as const).map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setAudience(opt.value)}
              className={`rounded-xl border py-2 text-xs font-semibold transition ${
                audience === opt.value
                  ? "border-primary bg-primary/10 text-primary"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <p className="mt-1 text-[11px] text-muted-foreground">
          Solo questions never appear in group games, so solo answers cannot spoil a group game.
        </p>

        <label className="mt-5 block text-xs uppercase tracking-widest text-muted-foreground">Round type</label>
        <div className="mt-1 grid grid-cols-3 gap-2">
          {([
            { value: "auto", label: "MAP + FLIP" },
            { value: "map", label: "MAP only" },
            { value: "flip", label: "FLIP only" },
          ] as const).map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setChallengeType(opt.value)}
              className={`rounded-xl border py-2 text-xs font-semibold transition ${
                challengeType === opt.value
                  ? "border-primary bg-primary/10 text-primary"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <p className="mt-1 text-[11px] text-muted-foreground">
          MAP + FLIP alternates the challenge each round (MAP, FLIP, MAP…).
        </p>

        <label className="mt-5 block text-xs uppercase tracking-widest text-muted-foreground">FLIP answer (Facts Today principle)</label>
        <select
          value={flipPrinciple}
          onChange={(e) => setFlipPrinciple(e.target.value)}
          className="mt-1 w-full rounded-2xl border bg-background/50 p-3 outline-none focus:border-primary"
        >
          {FLIP_PRINCIPLES.map((p) => (
            <option key={p.code} value={p.code}>{p.code} · {p.name}</option>
          ))}
        </select>
        <p className="mt-1 text-[11px] text-muted-foreground">
          {FLIP_PRINCIPLES.find((p) => p.code === flipPrinciple)?.meaning}
        </p>

        <label className="mt-5 block text-xs uppercase tracking-widest text-muted-foreground">FLIP explanation</label>
        <textarea
          value={flipExplanation}
          onChange={(e) => setFlipExplanation(e.target.value)}
          rows={2}
          placeholder="Shown on the reveal screen in FLIP rounds"
          className="mt-1 w-full resize-none rounded-2xl border bg-background/50 p-3 outline-none focus:border-primary"
        />

        <label className="mt-5 block text-xs uppercase tracking-widest text-muted-foreground">Difficulty</label>
        <div className="mt-1 flex gap-2">
          {(["easy", "medium", "hard"] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDifficulty(d)}
              className={`flex-1 rounded-xl border py-2 text-xs font-semibold uppercase tracking-widest transition ${
                difficulty === d
                  ? "border-primary bg-primary/10 text-primary"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {d}
            </button>
          ))}
        </div>

        <label className="mt-5 block text-xs uppercase tracking-widest text-muted-foreground">Clue</label>
        <div className="mt-2 grid grid-cols-4 gap-2">
          {([
            { value: "none", label: "None", icon: X },
            { value: "text", label: "Text", icon: Type },
            { value: "image", label: "Image", icon: Image },
            { value: "video", label: "Video", icon: Video },
          ] as const).map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => handleClueTypeChange(opt.value)}
              className={`flex flex-col items-center gap-1 rounded-2xl border-2 p-3 transition ${
                clueType === opt.value
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-transparent bg-muted/30 text-muted-foreground hover:bg-muted/50 hover:text-foreground"
              }`}
            >
              <opt.icon className="h-4 w-4" />
              <span className="text-[11px] font-semibold">{opt.label}</span>
            </button>
          ))}
        </div>

        {clueType === "text" && (
          <div className="mt-4">
            <label className="text-xs uppercase tracking-widest text-muted-foreground">Clue text</label>
            <textarea
              value={clueContent}
              onChange={(e) => setClueContent(e.target.value)}
              rows={3}
              placeholder="Enter the clue text the Seer will see..."
              className="mt-1 w-full resize-none rounded-2xl border bg-background/50 p-3 outline-none focus:border-primary"
            />
          </div>
        )}

        {clueType === "image" && (
          <div className="mt-4">
            <label className="text-xs uppercase tracking-widest text-muted-foreground">Clue image</label>
            <div
              onClick={() => fileInputRef.current?.click()}
              className={`mt-1 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-5 transition ${
                clueContent ? "border-primary/30 bg-primary/5" : "border-muted-foreground/30 hover:border-primary/50 hover:bg-muted/30"
              }`}
            >
              {clueContent ? (
                <div className="relative w-full">
                  <img src={clueContent} alt="Clue preview" className="h-auto max-h-48 w-full rounded-xl object-contain" />
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setClueContent(""); }}
                    className="absolute -right-2 -top-2 rounded-full border bg-card p-1 text-muted-foreground hover:text-destructive"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2 text-muted-foreground">
                  {clueUploading ? <Loader2 className="h-8 w-8 animate-spin text-primary" /> : (
                    <>
                      <Upload className="h-8 w-8" />
                      <span className="text-sm font-medium">Click to upload clue image</span>
                      <span className="text-xs">PNG, JPG, GIF, WebP (max 5MB)</span>
                    </>
                  )}
                </div>
              )}
            </div>
            <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleClueImageUpload} />
          </div>
        )}

        {clueType === "video" && (
          <div className="mt-4">
            <label className="text-xs uppercase tracking-widest text-muted-foreground">Clue video</label>
            <div className={`mt-1 rounded-2xl border-2 border-dashed p-5 ${clueContent ? "border-primary/30 bg-primary/5" : "border-muted-foreground/30"}`}>
              {clueContent ? (
                <div className="relative w-full">
                  <video src={clueContent} controls playsInline className="max-h-56 w-full rounded-xl bg-black object-contain" />
                  <button
                    type="button"
                    onClick={() => setClueContent("")}
                    className="absolute -right-2 -top-2 rounded-full border bg-card p-1 text-muted-foreground hover:text-destructive"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => document.getElementById("clue-video-input")?.click()}
                  className="flex w-full flex-col items-center gap-2 text-muted-foreground"
                >
                  {clueUploading ? <Loader2 className="h-8 w-8 animate-spin text-primary" /> : (
                    <>
                      <Upload className="h-8 w-8" />
                      <span className="text-sm font-medium">Click to upload clue video</span>
                      <span className="text-xs">MP4, WebM or MOV. No time limit. Max 95MB.</span>
                    </>
                  )}
                </button>
              )}
            </div>
            <input id="clue-video-input" type="file" accept="video/*" className="hidden" onChange={handleClueVideoUpload} />
          </div>
        )}

        <label className="mt-5 block text-xs uppercase tracking-widest text-muted-foreground">Why it fits (friction explanation)</label>
        <textarea
          value={friction}
          onChange={(e) => setFriction(e.target.value)}
          rows={2}
          placeholder="Shown on the reveal screen..."
          className="mt-1 w-full resize-none rounded-2xl border bg-background/50 p-3 outline-none focus:border-primary"
        />

        {uploadNote && statementUploading === "" && (
          <p className="mt-3 text-xs font-semibold text-[#08717d]">{uploadNote}</p>
        )}
        {error && (
          <p className="mt-3 rounded-xl border border-destructive/30 bg-[#fff1f1] px-3 py-2 text-xs font-bold text-destructive">{error}</p>
        )}

        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-full border px-5 py-2.5 text-sm font-medium">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-full bg-primary-gradient px-5 py-2.5 text-sm font-bold text-primary-foreground disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            {card.id ? "Save changes" : "Create card"}
          </button>
        </div>
      </div>
    </div>
  );
}

type AiDraft = ApiGeneratedCard & { keep: boolean }

function GenerateModal({
  deckId,
  categories,
  onClose,
  onCreated,
}: {
  deckId: string
  categories: ApiCategory[]
  onClose: () => void
  onCreated: (cards: ApiStatementCard[]) => void
}) {
  const [count, setCount] = useState(5)
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard' | 'mixed'>('medium')
  const [topic, setTopic] = useState('')
  const [audience, setAudience] = useState<'both' | 'solo' | 'group'>('both')
  const [picked, setPicked] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [drafts, setDrafts] = useState<AiDraft[]>([])

  const chosen = drafts.filter((d) => d.keep && d.statement_text.trim())

  async function generate() {
    setLoading(true)
    setError('')
    try {
      const res = await api.generateCards(deckId, {
        count,
        difficulty,
        category_ids: picked.length ? picked : undefined,
        topic: topic.trim() || undefined,
        audience,
      })
      setDrafts(res.map((d) => ({ ...d, keep: true })))
    } catch (e: any) {
      setError(e.message || 'Could not generate statements')
    } finally {
      setLoading(false)
    }
  }

  async function addToDeck() {
    if (chosen.length === 0) return
    setSaving(true)
    setError('')
    try {
      const created = await api.bulkCreateCards(
        deckId,
        chosen.map((d) => ({
          statement_text: d.statement_text.trim(),
          correct_category_id: d.correct_category_id,
          friction_explanation: d.friction_explanation,
          clue_content: d.clue_content,
          difficulty: d.difficulty,
          flip_principle: d.flip_principle,
          flip_explanation: d.flip_explanation,
          audience: d.audience || audience,
          challenge_type: d.challenge_type || 'auto',
        }))
      )
      onCreated(created)
    } catch (e: any) {
      setError(e.message || 'Could not add the cards')
    } finally {
      setSaving(false)
    }
  }

  function updateDraft(index: number, patch: Partial<AiDraft>) {
    setDrafts((ds) => ds.map((d, i) => (i === index ? { ...d, ...patch } : d)))
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur md:items-center">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-t-3xl border bg-card md:rounded-3xl">
        <div className="flex items-center justify-between border-b px-5 py-4">
          <div className="flex items-center gap-2 font-display text-xl font-bold">
            <Sparkles className="h-5 w-5 text-primary" /> AI statements
          </div>
          <button onClick={onClose} className="rounded-full p-1 text-muted-foreground hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div className="grid gap-3 sm:grid-cols-[110px_1fr]">
            <div>
              <label className="text-xs uppercase tracking-widest text-muted-foreground">How many</label>
              <input
                type="number"
                min={1}
                max={12}
                value={count}
                onChange={(e) => setCount(Math.max(1, Math.min(12, Number(e.target.value) || 1)))}
                className="mt-1 w-full rounded-2xl border bg-background/50 p-3 outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="text-xs uppercase tracking-widest text-muted-foreground">Topic (optional)</label>
              <input
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Work, family, news…"
                className="mt-1 w-full rounded-2xl border bg-background/50 p-3 outline-none focus:border-primary"
              />
            </div>
          </div>

          <div>
            <label className="text-xs uppercase tracking-widest text-muted-foreground">Difficulty</label>
            <div className="mt-1 flex gap-2">
              {(['easy', 'medium', 'hard', 'mixed'] as const).map((d) => (
                <button
                  key={d}
                  onClick={() => setDifficulty(d)}
                  className={`flex-1 rounded-xl border py-2 text-xs font-semibold uppercase tracking-widest transition ${
                    difficulty === d
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs uppercase tracking-widest text-muted-foreground">Questions for</label>
            <div className="mt-1 flex gap-2">
              {([
                { value: 'both', label: 'Everyone' },
                { value: 'solo', label: 'Solo only' },
                { value: 'group', label: 'Group only' },
              ] as const).map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setAudience(opt.value)}
                  className={`flex-1 rounded-xl border py-2 text-xs font-semibold transition ${
                    audience === opt.value
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Solo questions stay out of group games so solo play cannot spoil a group game.
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs uppercase tracking-widest text-muted-foreground">Patterns</label>
              {picked.length > 0 && (
                <button onClick={() => setPicked([])} className="text-[11px] text-muted-foreground hover:text-foreground">
                  All patterns
                </button>
              )}
            </div>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {categories.map((cat) => {
                const on = picked.includes(cat.id)
                return (
                  <button
                    key={cat.id}
                    onClick={() =>
                      setPicked((p) => (on ? p.filter((id) => id !== cat.id) : [...p, cat.id]))
                    }
                    className="rounded-full border px-3 py-1 text-xs font-semibold transition"
                    style={
                      on
                        ? { background: `${cat.color_hex}22`, color: cat.color_hex, borderColor: `${cat.color_hex}66` }
                        : undefined
                    }
                  >
                    {cat.short_code || cat.name}
                  </button>
                )
              })}
            </div>
          </div>

          <button
            onClick={generate}
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-primary-gradient px-5 py-2.5 text-sm font-bold text-primary-foreground disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {loading ? 'Writing…' : drafts.length ? 'Generate again' : 'Generate'}
          </button>

          {error && <p className="text-sm text-destructive">{error}</p>}

          {drafts.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs uppercase tracking-widest text-muted-foreground">
                  Drafts ({chosen.length} of {drafts.length})
                </div>
                <div className="flex gap-2 text-[11px]">
                  <button onClick={() => setDrafts((ds) => ds.map((d) => ({ ...d, keep: true })))} className="text-muted-foreground hover:text-foreground">All</button>
                  <button onClick={() => setDrafts((ds) => ds.map((d) => ({ ...d, keep: false })))} className="text-muted-foreground hover:text-foreground">None</button>
                </div>
              </div>

              {drafts.map((d, i) => (
                <div key={i} className={`rounded-2xl border p-3 transition ${d.keep ? 'bg-background/40' : 'opacity-50'}`}>
                  <div className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      checked={d.keep}
                      onChange={(e) => updateDraft(i, { keep: e.target.checked })}
                      className="mt-1.5 h-4 w-4 shrink-0"
                      style={{ accentColor: '#A2C22E' }}
                    />
                    <div className="min-w-0 flex-1 space-y-2">
                      <textarea
                        value={d.statement_text}
                        onChange={(e) => updateDraft(i, { statement_text: e.target.value })}
                        rows={2}
                        className="w-full resize-none rounded-xl border bg-background/50 p-2.5 text-sm outline-none focus:border-primary"
                      />
                      <div className="grid gap-2 sm:grid-cols-2">
                        <select
                          value={d.correct_category_id}
                          onChange={(e) => {
                            const cat = categories.find((c) => c.id === e.target.value);
                            updateDraft(i, {
                              correct_category_id: e.target.value,
                              flip_principle: flipPrincipleForCategory(cat?.short_code, cat?.name),
                            });
                          }}
                          className="rounded-xl border bg-background/50 p-2 text-xs outline-none focus:border-primary"
                        >
                          {categories.map((cat) => (
                            <option key={cat.id} value={cat.id}>{cat.short_code || cat.name} · {cat.name}</option>
                          ))}
                        </select>
                        <select
                          value={d.difficulty}
                          onChange={(e) => updateDraft(i, { difficulty: e.target.value as AiDraft['difficulty'] })}
                          className="rounded-xl border bg-background/50 p-2 text-xs uppercase tracking-widest outline-none focus:border-primary"
                        >
                          {(['easy', 'medium', 'hard'] as const).map((lvl) => (
                            <option key={lvl} value={lvl}>{lvl}</option>
                          ))}
                        </select>
                        <select
                          value={d.flip_principle || flipPrincipleForCategory(categories.find((c) => c.id === d.correct_category_id)?.short_code, categories.find((c) => c.id === d.correct_category_id)?.name)}
                          onChange={(e) => updateDraft(i, { flip_principle: e.target.value })}
                          aria-label="FLIP answer"
                          className="rounded-xl border bg-background/50 p-2 text-xs outline-none focus:border-primary"
                        >
                          {FLIP_PRINCIPLES.map((p) => (
                            <option key={p.code} value={p.code}>FLIP {p.code} · {p.name}</option>
                          ))}
                        </select>
                        <select
                          value={d.audience || audience}
                          onChange={(e) => updateDraft(i, { audience: e.target.value as AiDraft['audience'] })}
                          aria-label="Questions for"
                          className="rounded-xl border bg-background/50 p-2 text-xs outline-none focus:border-primary"
                        >
                          <option value="both">Solo + group</option>
                          <option value="solo">Solo only</option>
                          <option value="group">Group only</option>
                        </select>
                      </div>
                      <textarea
                        value={d.flip_explanation || ''}
                        onChange={(e) => updateDraft(i, { flip_explanation: e.target.value })}
                        rows={2}
                        placeholder="Why the Facts Today principle flips it (FLIP rounds)"
                        className="w-full resize-none rounded-xl border bg-background/50 p-2 text-xs outline-none focus:border-primary"
                      />
                      <input
                        value={d.clue_content}
                        onChange={(e) => updateDraft(i, { clue_content: e.target.value })}
                        placeholder="Clue (optional)"
                        className="w-full rounded-xl border bg-background/50 p-2 text-xs outline-none focus:border-primary"
                      />
                      <textarea
                        value={d.friction_explanation}
                        onChange={(e) => updateDraft(i, { friction_explanation: e.target.value })}
                        rows={2}
                        placeholder="Why it fits"
                        className="w-full resize-none rounded-xl border bg-background/50 p-2 text-xs outline-none focus:border-primary"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t px-5 py-4">
          <button onClick={onClose} className="rounded-full border px-5 py-2.5 text-sm font-medium">Close</button>
          <button
            onClick={addToDeck}
            disabled={saving || chosen.length === 0}
            className="inline-flex items-center gap-1.5 rounded-full bg-primary-gradient px-5 py-2.5 text-sm font-bold text-primary-foreground disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            {saving ? 'Adding…' : `Add ${chosen.length} to deck`}
          </button>
        </div>
      </div>
    </div>
  )
}

function TeamTab() {
  const [users, setUsers] = useState<ApiUser[]>([])
  const [query, setQuery] = useState("")
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState("")
  const me = useAuth((s) => s.user)

  useEffect(() => {
    let cancelled = false
    const t = setTimeout(() => {
      setLoading(true)
      api.getAdminUsers(query.trim() || undefined)
        .then((list) => { if (!cancelled) { setUsers(list); setError("") } })
        .catch((e: any) => { if (!cancelled) setError(e.message || "Could not load accounts") })
        .finally(() => { if (!cancelled) setLoading(false) })
    }, 250)
    return () => { cancelled = true; clearTimeout(t) }
  }, [query])

  async function toggleRole(user: ApiUser) {
    const next = user.role === "admin" ? "player" : "admin"
    setBusyId(user.id)
    setError("")
    try {
      const updated = await api.setUserRole(user.id, next)
      setUsers((list) => list.map((u) => (u.id === user.id ? { ...u, role: updated.role ?? next } : u)))
    } catch (e: any) {
      setError(e.message || "Could not change that account")
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-display text-[1.5rem] font-bold">Team authorisation</div>
          <p className="mt-1 max-w-xl text-xs font-medium leading-relaxed text-muted-foreground">
            Admins can manage decks and questions, and get the in-game admin editor.
            Promote every Commons admin here, or list their emails in the backend
            <span className="mx-1 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-foreground">ADMIN_EMAILS</span>
            secret so they are promoted automatically when they sign in.
          </p>
        </div>
        <div className="flex min-w-0 max-w-full items-center gap-2 rounded-full border bg-background/40 px-3 py-2">
          <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name or email"
            className="w-40 min-w-0 bg-transparent text-sm outline-none sm:w-44"
          />
        </div>
      </div>

      {error && <p className="mb-3 text-xs text-destructive">{error}</p>}

      <div className="overflow-hidden rounded-3xl border bg-card">
        {loading && users.length === 0 ? (
          <div className="grid place-items-center py-16">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        ) : users.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">No accounts found.</p>
        ) : (
          <ul>
            {users.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center gap-3 border-b border-white/5 p-3 last:border-0">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/15 font-display text-xs font-bold text-primary">
                  {u.display_name.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">
                    {u.display_name}
                    {me?.id === u.id && <span className="ml-1 text-[10px] uppercase tracking-widest text-primary">you</span>}
                  </div>
                  <div className="truncate text-[11px] text-muted-foreground">{u.email || "no email (embedded account)"}</div>
                </div>
                <div className="flex w-full items-center justify-between gap-2 pl-12 sm:w-auto sm:justify-start sm:pl-0">
                  <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest ${u.role === "admin" ? "bg-primary/20 text-primary" : "border text-muted-foreground"}`}>
                    {u.role}
                  </span>
                  <button
                    onClick={() => toggleRole(u)}
                    disabled={busyId === u.id || (me?.id === u.id && u.role === "admin")}
                    className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold hover:bg-card disabled:opacity-40"
                  >
                    {busyId === u.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : u.role === "admin" ? (
                      <ShieldOff className="h-3.5 w-3.5" />
                    ) : (
                      <ShieldCheck className="h-3.5 w-3.5" />
                    )}
                    {u.role === "admin" ? "Remove admin" : "Make admin"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function TutorialTab() {
  const [uploading, setUploading] = useState(false)
  const [tutorialInfo, setTutorialInfo] = useState<{ exists: boolean; url?: string; filename?: string; uploadedAt?: number } | null>(null)
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState("")
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    api.getTutorialInfo()
      .then(setTutorialInfo)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith('video/')) {
      setMessage('Please select a video file.')
      return
    }

    if (file.size > 99 * 1024 * 1024) {
      setMessage('Video must be under 99MB.')
      return
    }

    setUploading(true)
    setMessage("")
    try {
      const result = await api.uploadTutorial(file)
      setTutorialInfo({ exists: true, ...result, url: api.TUTORIAL_VIDEO_URL })
      setMessage('Tutorial uploaded successfully!')
    } catch (e: any) {
      setMessage(e.message || 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div className="font-display text-[1.5rem] font-bold">Tutorial Video</div>
      </div>

      <div className="rounded-3xl border bg-card p-6">
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <Video className="h-8 w-8 text-primary" />
            <div>
              <div className="font-semibold">How to play video</div>
              <div className="text-xs text-muted-foreground">
                {tutorialInfo?.exists
                  ? `Current: ${tutorialInfo.filename} (uploaded ${new Date(tutorialInfo.uploadedAt!).toLocaleDateString()})`
                  : 'No tutorial uploaded yet'}
              </div>
            </div>
          </div>

          {tutorialInfo?.exists && tutorialInfo.url && (
            <div className="max-w-lg aspect-video rounded-xl overflow-hidden border bg-black">
              <video className="h-full w-full" controls>
                <source src={tutorialInfo.url} type={tutorialInfo.url!.endsWith('.webm') ? 'video/webm' : tutorialInfo.url!.endsWith('.mov') ? 'video/quicktime' : 'video/mp4'} />
              </video>
            </div>
          )}

          <div
            onClick={() => fileInputRef.current?.click()}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 transition ${
              uploading ? 'border-primary/30 bg-primary/5' : 'border-muted-foreground/30 hover:border-primary/50 hover:bg-muted/30'
            }`}
          >
            {uploading ? (
              <div className="flex flex-col items-center gap-2">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <span className="text-sm text-muted-foreground">Uploading...</span>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2 text-muted-foreground">
                <Upload className="h-8 w-8" />
                <span className="text-sm font-medium">
                  {tutorialInfo?.exists ? 'Replace tutorial video' : 'Upload tutorial video'}
                </span>
                <span className="text-xs">MP4, WebM, MOV (max 99MB)</span>
              </div>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            className="hidden"
            onChange={handleUpload}
          />

          {message && (
            <div className={`text-sm ${message.includes('success') ? 'text-green-500' : 'text-destructive'}`}>
              {message}
            </div>
          )}

          {tutorialInfo?.exists && (
            <a
              href={tutorialInfo.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
            >
              <ExternalLink className="h-3 w-3" /> Open video directly
            </a>
          )}
        </div>
      </div>
    </div>
  )
}
