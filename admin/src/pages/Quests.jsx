import { useCallback, useEffect, useMemo, useState } from "react";
import { getQuests, createQuest, saveQuest, deleteQuest, uploadQuestImage, removeQuestImage } from "../api/admin";
import ImageSlot from "../components/ImageSlot";
import * as Q from "./Quests.styles";

/**
 * Quests: written here, played later. Each quest has a category, a starting
 * and an ending NPC, requirements, objectives, the conversation at each end
 * (with the player's two answers) and optional artwork for that conversation.
 *
 * The game doesn't run quests yet — this is where they're written.
 */

const CATEGORIES = [
  { key: "tutorial", label: "Tutorial", icon: "🎓" },
  { key: "daily", label: "Daily", icon: "☀️" },
  { key: "weekly", label: "Weekly", icon: "📅" },
  { key: "event", label: "Events", icon: "🎉" },
];
const CATEGORY_LABEL = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.label]));

let objectiveSeq = 0;
const newObjectiveId = () => `o${Date.now().toString(36)}${(objectiveSeq++).toString(36)}`;
/** One task: a whole "single" objective, or one step of a chain. */
const blankTask = () => ({ id: newObjectiveId(), type: null, description: "", amount: 1, hint: "", npc_id: "", npc_text: "" });
const blankObjective = () => ({ ...blankTask(), kind: "single", steps: [] });
const fillTask = (t) => ({ ...blankTask(), ...t, hint: t.hint || "", npc_id: t.npc_id || "", npc_text: t.npc_text || "" });

const blankQuest = (category = "tutorial") => ({
  isNew: true,
  category,
  title: "",
  start_npc_id: "",
  end_npc_id: "",
  min_level: 1,
  objectives: [blankObjective()],
  start_text: "",
  start_accept: "",
  start_decline: "",
  end_text: "",
  end_accept: "",
  end_decline: "",
  prerequisites: [],
  is_active: false,
  start_portrait_url: null,
  start_chatbox_url: null,
  end_portrait_url: null,
  end_chatbox_url: null,
});

const fromQuest = (q) => ({
  ...q,
  start_npc_id: q.start_npc_id || "",
  end_npc_id: q.end_npc_id || "",
  objectives: q.objectives?.length
    ? q.objectives.map((o) => ({ ...fillTask(o), kind: o.kind === "chain" ? "chain" : "single", steps: (o.steps || []).map(fillTask) }))
    : [blankObjective()],
  prerequisites: [...(q.prerequisites || [])],
});

/** Objectives and steps the admin left completely empty aren't saved. */
const isBlankTask = (t) => !t.description.trim() && !t.type && !t.npc_id;
const isBlankObjective = (o) => !o.hint.trim() && (o.kind === "chain" ? o.steps.every(isBlankTask) : isBlankTask(o));

const taskPayload = (t) => ({
  id: t.id,
  type: t.type || null,
  description: t.description,
  amount: Number(t.amount) || 1,
  npc_id: t.npc_id || null,
  npc_text: t.npc_id ? t.npc_text : "",
});

const objectivePayload = (o) =>
  o.kind === "chain"
    ? { id: o.id, kind: "chain", hint: o.hint, steps: o.steps.filter((t) => !isBlankTask(t)).map(taskPayload) }
    : { kind: "single", hint: o.hint, ...taskPayload(o) };

/** A task's own fields — including its id and its conversation pictures, which travel with it. */
const taskFields = (t) => ({
  id: t.id,
  type: t.type,
  description: t.description,
  amount: t.amount,
  npc_id: t.npc_id,
  npc_text: t.npc_text,
  npc_portrait_url: t.npc_portrait_url,
  npc_chatbox_url: t.npc_chatbox_url,
});

/** Single -> chain: what was there becomes step 1 (the hint stays with the objective). */
const toChain = (o) => ({ ...o, id: newObjectiveId(), kind: "chain", steps: [taskFields(o)] });

/** Chain -> single: its first step becomes the task. */
const toSingle = (o) => {
  const first = o.steps.find((t) => !isBlankTask(t)) || blankTask();
  return { ...o, ...taskFields(first), kind: "single", steps: [] };
};

// ── Conversation pictures ───────────────────────────────────
// Each conversation with an NPC can have a "portrait" (behind the chat box)
// and a "chatbox" picture. A conversation is "start" / "end" (the starting /
// ending NPC) or a task id (an objective's or chain step's NPC).

const SIDE_TARGETS = ["start", "end"];
const tasksOf = (objectives) => objectives.flatMap((o) => (o.kind === "chain" ? o.steps : [o]));
const pendingKey = (target, kind) => `${target}:${kind}`;
const splitKey = (key) => [key.slice(0, key.lastIndexOf(":")), key.slice(key.lastIndexOf(":") + 1)];

/** A conversation's saved picture (null if none), or undefined when it has no NPC. */
function savedImage(quest, target, kind) {
  if (SIDE_TARGETS.includes(target)) return quest[`${target}_npc_id`] ? quest[`${target}_${kind}_url`] || null : undefined;
  const task = tasksOf(quest.objectives || []).find((t) => t.id === target);
  return task?.npc_id ? task[`npc_${kind}_url`] || null : undefined;
}

/** The draft with one saved picture replaced. */
function withImage(draft, target, kind, url) {
  if (SIDE_TARGETS.includes(target)) return { ...draft, [`${target}_${kind}_url`]: url };
  const set = (t) => (t.id === target ? { ...t, [`npc_${kind}_url`]: url } : t);
  return { ...draft, objectives: draft.objectives.map((o) => (o.kind === "chain" ? { ...o, steps: o.steps.map(set) } : set(o))) };
}

export default function Quests() {
  const [quests, setQuests] = useState([]);
  const [npcs, setNpcs] = useState([]);
  const [loaded, setLoaded] = useState(false);
  // "list" (Available quests) or "new" (New quest), from the rail.
  const [view, setView] = useState("list");
  const [draft, setDraft] = useState(null);
  // Pictures chosen but not uploaded yet: { "<target>:<kind>": { file, url } }.
  const [pending, setPending] = useState({});
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await getQuests();
      setQuests(data.quests);
      setNpcs(data.npcs);
      return data;
    } catch (e) {
      setError(e.message);
      return null;
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const clearPending = () =>
    setPending((p) => {
      for (const v of Object.values(p)) URL.revokeObjectURL(v.url);
      return {};
    });

  const npcById = useMemo(() => new Map(npcs.map((n) => [n.id, n])), [npcs]);
  const questById = useMemo(() => new Map(quests.map((q) => [q.id, q])), [quests]);
  const byCategory = useMemo(
    () => CATEGORIES.map((c) => ({ ...c, quests: quests.filter((q) => q.category === c.key) })),
    [quests]
  );

  const confirmLeave = () => !dirty || window.confirm("Discard your unsaved changes?");

  const open = (quest, nextView) => {
    if (!confirmLeave()) return false;
    setView(nextView);
    setDraft(quest ? fromQuest(quest) : nextView === "new" ? blankQuest(draft?.isNew ? draft.category : "tutorial") : null);
    clearPending();
    setDirty(false);
    setError(null);
    setSaved(null);
    return true;
  };

  const set = (patch) => {
    setDraft((d) => ({ ...d, ...patch }));
    setDirty(true);
    setSaved(null);
  };

  const setObjective = (i, patch) =>
    set({ objectives: draft.objectives.map((o, j) => (j === i ? { ...o, ...patch } : o)) });
  const setStep = (i, k, patch) =>
    setObjective(i, { steps: draft.objectives[i].steps.map((t, j) => (j === k ? { ...t, ...patch } : t)) });

  // A new quest starts over with a blank form for the chosen type. An existing
  // quest just moves to the other type, keeping what was written.
  const switchCategory = (category) => {
    if (category === draft.category) return;
    if (!draft.isNew) { set({ category }); return; }
    if (dirty && !window.confirm("Switch quest type? What you've written so far will be cleared.")) return;
    setDraft(blankQuest(category));
    clearPending();
    setDirty(false);
    setError(null);
    setSaved(null);
  };

  const switchKind = (i, kind) => {
    const o = draft.objectives[i];
    if (o.kind === kind) return;
    if (kind === "single") {
      const used = o.steps.filter((t) => !isBlankTask(t)).length;
      if (used > 1 && !window.confirm(`Turn this chain back into a single objective? Only its first step is kept; the other ${used - 1} will be removed.`)) return;
    }
    setObjective(i, kind === "chain" ? toChain(o) : toSingle(o));
  };

  const chooseFile = (target, kind, file) => {
    if (!file) return;
    if (!["image/png", "image/webp"].includes(file.type)) {
      setError("Only PNG or WebP images are supported.");
      return;
    }
    setError(null);
    const key = pendingKey(target, kind);
    setPending((p) => {
      if (p[key]) URL.revokeObjectURL(p[key].url);
      return { ...p, [key]: { file, url: URL.createObjectURL(file) } };
    });
    setDirty(true);
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      const payload = {
        category: draft.category,
        title: draft.title,
        start_npc_id: draft.start_npc_id || null,
        end_npc_id: draft.end_npc_id || null,
        min_level: Number(draft.min_level) || 1,
        objectives: draft.objectives.filter((o) => !isBlankObjective(o)).map(objectivePayload),
        start_text: draft.start_text,
        start_accept: draft.start_accept,
        start_decline: draft.start_decline,
        end_text: draft.end_text,
        end_accept: draft.end_accept,
        end_decline: draft.end_decline,
        prerequisites: draft.prerequisites,
        is_active: draft.is_active,
      };
      let { quest } = draft.isNew ? await createQuest(payload) : await saveQuest(draft.id, payload);
      const prerequisites = quest.prerequisites;
      // It exists now: if an upload below fails, saving again must update it, not create another.
      if (draft.isNew) setDraft((d) => ({ ...d, id: quest.id, isNew: false }));
      for (const [key, p] of Object.entries(pending)) {
        const [target, kind] = splitKey(key);
        // Skip pictures whose conversation lost its NPC (or was removed) before saving.
        if (savedImage(quest, target, kind) === undefined) continue;
        ({ quest } = await uploadQuestImage(quest.id, target, kind, p.file));
      }
      await load();
      setDraft(fromQuest({ ...quest, prerequisites }));
      setView("list");
      clearPending();
      setDirty(false);
      setSaved(draft.isNew ? "Quest created." : "Saved.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const dropImage = async (target, kind) => {
    const key = pendingKey(target, kind);
    if (pending[key]) {
      setPending((p) => {
        URL.revokeObjectURL(p[key].url);
        const next = { ...p };
        delete next[key];
        return next;
      });
      return;
    }
    if (draft.isNew || !savedImage(draft, target, kind)) return;
    setBusy(true);
    try {
      await removeQuestImage(draft.id, target, kind);
      await load();
      setDraft((d) => withImage(d, target, kind, null));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const needed = quests.filter((q) => q.prerequisites.includes(draft.id));
    const warning = needed.length
      ? `\n\n${needed.length === 1 ? `"${needed[0].title}" requires` : `${needed.length} quests require`} it — that requirement will be removed.`
      : "";
    if (!window.confirm(`Delete "${draft.title}"? This can't be undone.${warning}`)) return;
    setBusy(true);
    try {
      await deleteQuest(draft.id);
      setDraft(null);
      setDirty(false);
      setView("list");
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const npcName = (id) => npcById.get(id)?.name || null;
  const startNpc = npcById.get(draft?.start_npc_id);
  const endNpc = npcById.get(draft?.end_npc_id);
  const otherQuests = draft ? quests.filter((q) => q.id !== draft.id && !draft.prerequisites.includes(q.id)) : [];


  const npcSelect = (value, onChange, noneLabel, color) => (
    <Q.Select $color={color} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{noneLabel}</option>
      {npcs.map((n) => (
        <option key={n.id} value={n.id}>{n.name}{n.title ? ` (${n.title})` : ""}{n.is_active ? "" : " — hidden"}</option>
      ))}
    </Q.Select>
  );

  /** The two pictures for one conversation with `npc`. */
  const renderPictures = (target, npc) => {
    const shown = (kind) => pending[pendingKey(target, kind)]?.url || savedImage(draft, target, kind) || null;
    const npcPicture = npc.portrait_url || npc.image_url || null;
    return (
      <Q.Pictures>
        <ImageSlot
          title="🖼 NPC picture"
          url={shown("portrait")}
          fallback={npcPicture}
          pending={!!pending[pendingKey(target, "portrait")]}
          busy={busy}
          onChoose={(file) => chooseFile(target, "portrait", file)}
          onRemove={() => dropImage(target, "portrait")}
          fallbackNote={`None: ${npc.name}'s own conversation picture is used${npcPicture ? " (faded here)" : ""}.`}
          hint="Shown behind the chat box in this conversation."
        />
        <ImageSlot
          title="💬 Chat box"
          url={shown("chatbox")}
          wide
          pending={!!pending[pendingKey(target, "chatbox")]}
          busy={busy}
          onChoose={(file) => chooseFile(target, "chatbox", file)}
          onRemove={() => dropImage(target, "chatbox")}
          fallbackNote="None: the normal chat box is used."
          hint="Artwork for the chat box in this conversation. A wide transparent PNG/WebP works best."
        />
      </Q.Pictures>
    );
  };

  /** Type, what to do, amount and NPC (+ what they say) — one task. */
  const renderTask = (t, onChange, color) => {
    const npc = npcById.get(t.npc_id);
    return (
      <Q.Grid $cols={6}>
        <Q.Field $span={2}>
          <span>Type</span>
          <Q.Select value={t.type || ""} disabled>
            <option value="">No types yet</option>
          </Q.Select>
        </Q.Field>
        <Q.Field $span={3}>
          <span>What to do</span>
          <Q.Input $color={color} value={t.description} maxLength={200} onChange={(e) => onChange({ description: e.target.value })} />
        </Q.Field>
        <Q.Field>
          <span>Amount</span>
          <Q.Input $color={color} type="number" min={1} max={100000} value={t.amount} onChange={(e) => onChange({ amount: e.target.value })} />
        </Q.Field>
        <Q.Field $span={2}>
          <span>NPC to visit</span>
          {npcSelect(t.npc_id, (id) => onChange({ npc_id: id }), "No NPC", color)}
        </Q.Field>
        {npc && (
          <Q.Field $span={4} $color={color}>
            <span>💬 What {npc.name} says</span>
            <Q.TextArea $color={color} $rows={3} maxLength={1000} value={t.npc_text} onChange={(e) => onChange({ npc_text: e.target.value })} />
          </Q.Field>
        )}
        {npc && <div style={{ gridColumn: "span 6" }}>{renderPictures(t.id, npc)}</div>}
      </Q.Grid>
    );
  };

  const renderList = () => (
    <>
      {quests.length === 0 && (
        <Q.Empty>
          <p>No quests yet.</p>
          <Q.Button $variant="primary" onClick={() => open(null, "new")}>+ Write the first one</Q.Button>
        </Q.Empty>
      )}
      {byCategory.filter((c) => c.quests.length).map((c) => {
        const color = Q.CATEGORY_COLOR[c.key];
        return (
          <Q.Group key={c.key}>
            <Q.GroupHead $color={color}>
              <h3>{c.icon} {c.label}</h3>
              <span>{c.quests.length} quest{c.quests.length === 1 ? "" : "s"}</span>
            </Q.GroupHead>
            {c.quests.map((q) => {
              const from = npcName(q.start_npc_id);
              const to = npcName(q.end_npc_id);
              return (
                <Q.QuestRow key={q.id} $color={color} $muted={!q.is_active} onClick={() => open(q, "list")}>
                  <div>
                    <strong>{q.title}</strong>
                    <Q.Meta>
                      <span>▶ {from || "Quest list"}</span>
                      <span>🏁 {to || "Quest list"}</span>
                      <span>🎯 {q.objectives.length} objective{q.objectives.length === 1 ? "" : "s"}</span>
                      <span>⭐ Level {q.min_level}+</span>
                      {q.prerequisites.length > 0 && <span>🔒 Needs {q.prerequisites.length} quest{q.prerequisites.length === 1 ? "" : "s"}</span>}
                    </Q.Meta>
                  </div>
                  {q.is_active ? <Q.Badge $color={Q.GREEN}>Active</Q.Badge> : <Q.Badge $color="#8a8a96">Draft</Q.Badge>}
                </Q.QuestRow>
              );
            })}
          </Q.Group>
        );
      })}
    </>
  );

  const SIDES = [
    {
      side: "start",
      icon: "▶",
      label: "Starting NPC",
      color: Q.GREEN,
      none: "No starting NPC",
      noneNote: "The quest just shows in the quest list.",
      npc: startNpc,
      says: "says when offering the quest",
    },
    {
      side: "end",
      icon: "🏁",
      label: "Ending NPC",
      color: Q.ORANGE,
      none: "No ending NPC",
      noneNote: "The rewards are claimed from the quest list.",
      npc: endNpc,
      says: "says when you come back",
    },
  ];

  const renderEditor = () => {
    const catColor = Q.CATEGORY_COLOR[draft.category];
    return (
      <>
        {!draft.isNew && <Q.BackLink onClick={() => open(null, "list")}>← All quests</Q.BackLink>}

        <Q.EditorTitle>
          <h3>{draft.isNew ? "New quest" : draft.title || "Untitled quest"}</h3>
          <Q.Badge $color={catColor}>{CATEGORY_LABEL[draft.category]}</Q.Badge>
          {draft.is_active ? <Q.Badge $color={Q.GREEN}>Active</Q.Badge> : <Q.Badge $color="#8a8a96">Draft</Q.Badge>}
        </Q.EditorTitle>

        <Q.CategoryPicker>
          {CATEGORIES.map((c) => (
            <Q.CategoryButton
              key={c.key}
              $color={Q.CATEGORY_COLOR[c.key]}
              $active={draft.category === c.key}
              onClick={() => switchCategory(c.key)}
            >
              <span>{c.icon}</span>{c.label}
            </Q.CategoryButton>
          ))}
        </Q.CategoryPicker>

        {error && <Q.ErrorBox>{error}</Q.ErrorBox>}

        <Q.Panel $color={Q.GOLD}>
          <Q.PanelHead>
            <Q.PanelIcon $color={Q.GOLD}>📜</Q.PanelIcon>
            <div><h3>Quest</h3><p>The name players see.</p></div>
          </Q.PanelHead>
          <Q.Grid $cols={4}>
            <Q.Field $span={3}>
              <span>Title</span>
              <Q.Input value={draft.title} maxLength={80} onChange={(e) => set({ title: e.target.value })} />
            </Q.Field>
            <Q.Field as="div">
              <span>Status</span>
              <Q.Toggle $on={draft.is_active} title="Ready to be given to players once quests are in the game" style={{ minHeight: 44 }}>
                <input type="checkbox" checked={draft.is_active} onChange={(e) => set({ is_active: e.target.checked })} />
                <i />
                {draft.is_active ? "Active" : "Draft"}
              </Q.Toggle>
            </Q.Field>
          </Q.Grid>
        </Q.Panel>

        <Q.Panel $color={Q.TEAL}>
          <Q.PanelHead>
            <Q.PanelIcon $color={Q.TEAL}>🧝</Q.PanelIcon>
            <div><h3>Start and finish</h3><p>Who gives the quest and who you hand it in to. Both are optional.</p></div>
          </Q.PanelHead>
          <Q.Columns>
            {SIDES.map(({ side, icon, label, color, none, noneNote, npc, says }) => (
              <Q.Side key={side} $color={color}>
                <Q.SideHead $color={color}>{icon} {label}</Q.SideHead>
                {npcSelect(draft[`${side}_npc_id`], (id) => set({ [`${side}_npc_id`]: id }), none, color)}
                {!npc ? (
                  <Q.Note $color={color}>ℹ️ <span>{noneNote}</span></Q.Note>
                ) : (
                  <>
                    <Q.Field $color={color}>
                      <span>💬 What {npc.name} {says}</span>
                      <Q.TextArea
                        $color={color}
                        $rows={4}
                        maxLength={1000}
                        value={draft[`${side}_text`]}
                        onChange={(e) => set({ [`${side}_text`]: e.target.value })}
                      />
                    </Q.Field>
                    <Q.Answers>
                      <Q.Field $color={Q.GREEN}>
                        <span>✔ Positive answer</span>
                        <Q.Input $color={Q.GREEN} value={draft[`${side}_accept`]} maxLength={60} onChange={(e) => set({ [`${side}_accept`]: e.target.value })} />
                      </Q.Field>
                      <Q.Field $color={Q.RED}>
                        <span>✖ Negative answer</span>
                        <Q.Input $color={Q.RED} value={draft[`${side}_decline`]} maxLength={60} onChange={(e) => set({ [`${side}_decline`]: e.target.value })} />
                      </Q.Field>
                    </Q.Answers>
                    {renderPictures(side, npc)}
                  </>
                )}
              </Q.Side>
            ))}
          </Q.Columns>
          {npcs.length === 0 && <Q.Note $color={Q.ORANGE} style={{ marginTop: 14 }}>⚠️ No NPCs yet — add some in the NPCs tab first.</Q.Note>}
        </Q.Panel>

        <Q.Panel $color={Q.ORANGE}>
          <Q.PanelHead>
            <Q.PanelIcon $color={Q.ORANGE}>🔒</Q.PanelIcon>
            <div><h3>Requirements</h3><p>What a player needs before they can get this quest.</p></div>
          </Q.PanelHead>
          <Q.Grid $cols={4}>
            <Q.Field>
              <span>⭐ Required level</span>
              <Q.Input $color={Q.ORANGE} type="number" min={1} max={999} value={draft.min_level} onChange={(e) => set({ min_level: e.target.value })} />
            </Q.Field>
            <Q.Field as="div" $span={3}>
              <span>📋 Quests that must be finished first</span>
              <div>
                {draft.prerequisites.length > 0 && (
                  <Q.Chips>
                    {draft.prerequisites.map((id) => {
                      const q = questById.get(id);
                      const color = q ? Q.CATEGORY_COLOR[q.category] : Q.RED;
                      return (
                        <Q.Chip key={id} $color={color}>
                          {q?.title || "Deleted quest"} {q && <small>{CATEGORY_LABEL[q.category]}</small>}
                          <button title="Remove" onClick={() => set({ prerequisites: draft.prerequisites.filter((p) => p !== id) })}>✕</button>
                        </Q.Chip>
                      );
                    })}
                  </Q.Chips>
                )}
                <Q.Select
                  $color={Q.ORANGE}
                  value=""
                  disabled={otherQuests.length === 0}
                  onChange={(e) => e.target.value && set({ prerequisites: [...draft.prerequisites, e.target.value] })}
                >
                  <option value="">{otherQuests.length ? "+ Add a required quest…" : "No other quests to require"}</option>
                  {CATEGORIES.map((c) => {
                    const list = otherQuests.filter((q) => q.category === c.key);
                    return list.length ? (
                      <optgroup key={c.key} label={c.label}>
                        {list.map((q) => <option key={q.id} value={q.id}>{q.title}</option>)}
                      </optgroup>
                    ) : null;
                  })}
                </Q.Select>
              </div>
            </Q.Field>
          </Q.Grid>
        </Q.Panel>

        <Q.Panel $color={Q.BLUE}>
          <Q.PanelHead>
            <Q.PanelIcon $color={Q.BLUE}>🎯</Q.PanelIcon>
            <div><h3>Objectives</h3><p>Done in order, top to bottom. Types aren&apos;t set up yet — describe what to do for now.</p></div>
          </Q.PanelHead>

          {draft.objectives.map((o, i) => (
            <Q.Objective key={o.id}>
              <Q.ObjectiveHead>
                <Q.Num $color={o.kind === "chain" ? Q.TEAL : Q.BLUE}>{i + 1}</Q.Num>
                <h4>Objective {i + 1}</h4>
                <Q.KindSwitch role="group" aria-label="Objective kind">
                  <button type="button" data-kind="single" aria-pressed={o.kind === "single"} onClick={() => switchKind(i, "single")}>Single</button>
                  <button type="button" data-kind="chain" aria-pressed={o.kind === "chain"} onClick={() => switchKind(i, "chain")}>⛓ Chain</button>
                </Q.KindSwitch>
                <Q.Button
                  $variant="danger"
                  $small
                  style={{ marginLeft: "auto" }}
                  disabled={draft.objectives.length === 1 && isBlankObjective(o)}
                  onClick={() => set({ objectives: draft.objectives.length === 1 ? [blankObjective()] : draft.objectives.filter((_, j) => j !== i) })}
                >
                  🗑 Remove
                </Q.Button>
              </Q.ObjectiveHead>

              <Q.Field style={{ marginBottom: 14 }}>
                <span>💡 Hint</span>
                <small>Shown under the quest title in the quest list while this objective is the current one.</small>
                <Q.Input $color={Q.BLUE} value={o.hint} maxLength={300} onChange={(e) => setObjective(i, { hint: e.target.value })} />
              </Q.Field>

              {o.kind === "single" ? (
                renderTask(o, (patch) => setObjective(i, patch), Q.BLUE)
              ) : (
                <>
                  <Q.Note $color={Q.TEAL}>⛓ <span>Every step must be done, in order, before the next objective unlocks.</span></Q.Note>
                  <Q.Steps>
                    {o.steps.map((t, k) => (
                      <Q.Step key={t.id}>
                        <Q.ObjectiveHead style={{ marginBottom: 12 }}>
                          <Q.Num $small $color={Q.TEAL}>{k + 1}</Q.Num>
                          <h4 style={{ fontSize: 15 }}>Step {k + 1}</h4>
                          <Q.Button
                            $variant="ghost"
                            $small
                            style={{ marginLeft: "auto" }}
                            disabled={o.steps.length === 1}
                            onClick={() => setObjective(i, { steps: o.steps.filter((_, j) => j !== k) })}
                          >
                            ✕ Remove step
                          </Q.Button>
                        </Q.ObjectiveHead>
                        {renderTask(t, (patch) => setStep(i, k, patch), Q.TEAL)}
                      </Q.Step>
                    ))}
                    <Q.AddButton
                      $color={Q.TEAL}
                      style={{ marginTop: 0 }}
                      disabled={o.steps.length >= 20}
                      onClick={() => setObjective(i, { steps: [...o.steps, blankTask()] })}
                    >
                      + Add step
                    </Q.AddButton>
                  </Q.Steps>
                </>
              )}
            </Q.Objective>
          ))}

          <Q.AddButton
            $color={Q.BLUE}
            disabled={draft.objectives.length >= 20}
            onClick={() => set({ objectives: [...draft.objectives, blankObjective()] })}
          >
            + Add objective
          </Q.AddButton>
        </Q.Panel>

        <Q.Footer>
          <Q.Button $variant="primary" disabled={busy || !draft.title.trim()} onClick={save}>
            {busy ? "Saving…" : draft.isNew ? "✔ Create quest" : "✔ Save changes"}
          </Q.Button>
          {!draft.isNew && <Q.Button $variant="danger" disabled={busy} onClick={remove}>🗑 Delete quest</Q.Button>}
          {dirty && !busy && <Q.Status $color={Q.GOLD}>● Unsaved changes</Q.Status>}
          {saved && <Q.Status $color={Q.GREEN}>✔ {saved}</Q.Status>}
          {!draft.title.trim() && <Q.Status $color="#888">Give the quest a title to save it.</Q.Status>}
        </Q.Footer>
      </>
    );
  };

  return (
    <Q.Page>
      <Q.PageHead>
        <h2>📜 Quests</h2>
        <span>{quests.length} total</span>
      </Q.PageHead>

      {!loaded && <Q.Empty>Loading…</Q.Empty>}
      {loaded && !draft && error && <Q.ErrorBox>{error}</Q.ErrorBox>}

      {loaded && (
        <Q.Split>
          <Q.Rail>
            <Q.RailItem $active={view === "list"} onClick={() => open(null, "list")}>
              📚 Available quests <b>{quests.length}</b>
            </Q.RailItem>
            <Q.RailItem $active={view === "new"} onClick={() => view !== "new" && open(null, "new")}>
              ✨ New quest
            </Q.RailItem>
            <Q.RailCounts>
              {byCategory.map((c) => (
                <div key={c.key}>
                  <Q.Dot $color={Q.CATEGORY_COLOR[c.key]} />
                  {c.label}
                  <b>{c.quests.length}</b>
                </div>
              ))}
            </Q.RailCounts>
          </Q.Rail>
          <Q.Main>{draft ? renderEditor() : renderList()}</Q.Main>
        </Q.Split>
      )}
    </Q.Page>
  );
}
