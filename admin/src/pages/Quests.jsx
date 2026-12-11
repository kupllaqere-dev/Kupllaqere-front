import { useCallback, useEffect, useMemo, useState } from "react";
import styled from "styled-components";
import { getQuests, createQuest, saveQuest, deleteQuest, uploadQuestImage, removeQuestImage } from "../api/admin";
import ImageSlot from "../components/ImageSlot";
import * as U from "../components/editorUi";

/**
 * Quests: written here, played later. Each quest has a category, a starting
 * and an ending NPC, requirements, objectives, the conversation at each end
 * (with the player's two answers) and optional artwork for that conversation.
 *
 * The game doesn't run quests yet — this is where they're written.
 */

const CATEGORIES = [
  { key: "tutorial", label: "Tutorial" },
  { key: "daily", label: "Daily" },
  { key: "weekly", label: "Weekly" },
  { key: "event", label: "Events" },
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
  portrait_url: null,
  chatbox_url: null,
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

/** Single -> chain: what was there becomes step 1 (the hint stays with the objective). */
const toChain = (o) => ({
  ...o,
  kind: "chain",
  steps: o.steps.length ? o.steps : [isBlankTask(o) ? blankTask() : { ...taskPayloadless(o), id: newObjectiveId() }],
});

/** Chain -> single: its first step becomes the task. */
const toSingle = (o) => {
  const first = o.steps.find((t) => !isBlankTask(t)) || blankTask();
  return { ...o, ...taskPayloadless(first), kind: "single", steps: [] };
};

/** A task's own fields, without its id. */
const taskPayloadless = (t) => ({
  type: t.type, description: t.description, amount: t.amount, npc_id: t.npc_id, npc_text: t.npc_text,
});

const Rail = styled.nav`
  width: 190px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
  border-right: 1px solid #ffffff10;
  padding-right: 12px;
`;

const Main = styled(U.EditorPane)`
  display: flex;
  flex-direction: column;
`;

const Tabs = styled.div`
  display: flex;
  gap: 4px;
  border-bottom: 1px solid #ffffff14;
  margin-bottom: 6px;
`;

const Tab = styled.button`
  padding: 10px 18px;
  border: none;
  border-bottom: 2px solid ${({ $active }) => ($active ? U.GOLD : "transparent")};
  margin-bottom: -1px;
  background: transparent;
  color: ${({ $active }) => ($active ? "#fff" : "#888")};
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  &:hover { color: #fff; }
`;

const QuestRow = styled.button`
  width: 100%;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 4px 16px;
  padding: 11px 10px;
  border: none;
  border-bottom: 1px solid #ffffff0c;
  background: transparent;
  text-align: left;
  cursor: pointer;
  opacity: ${({ $muted }) => ($muted ? 0.55 : 1)};
  &:hover { background: rgba(255, 255, 255, 0.04); }

  strong { color: #eee; font-size: 14px; font-weight: 700; }
  span { color: #777; font-size: 12px; }
  em { grid-row: span 2; align-self: center; font-style: normal; font-size: 11px; color: #777; }
`;

const BackLink = styled.button`
  align-self: flex-start;
  border: none;
  background: none;
  padding: 0;
  margin-bottom: 10px;
  color: #888;
  font-size: 12px;
  cursor: pointer;
  &:hover { color: #fff; }
`;

const Columns = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
  @media (max-width: 1100px) { grid-template-columns: 1fr; }
`;

const Objective = styled.div`
  padding: 12px 0 14px;
  & + & { border-top: 1px solid #ffffff10; }
`;

const ObjectiveHead = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
  > span { font-size: 13px; font-weight: 700; color: #ddd; }
`;

const KindSwitch = styled.div`
  display: inline-flex;
  border: 1px solid #ffffff18;
  border-radius: 7px;
  overflow: hidden;
  button {
    padding: 4px 12px;
    border: none;
    background: transparent;
    color: #888;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    &:hover { color: #ddd; }
    &[aria-pressed="true"] { background: rgba(230, 185, 74, 0.15); color: ${U.GOLD}; }
    & + button { border-left: 1px solid #ffffff18; }
  }
`;

// A chain's steps, indented under it with a gold rule.
const Steps = styled.div`
  margin-top: 6px;
  padding-left: 16px;
  border-left: 2px solid rgba(230, 185, 74, 0.35);
`;

const Step = styled.div`
  padding: 10px 0 12px;
  & + & { border-top: 1px dashed #ffffff10; }
  ${ObjectiveHead} > span { font-weight: 600; color: #bbb; }
`;

const Answers = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin-top: 10px;
`;

const Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
`;

const Chip = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 6px 4px 10px;
  border-radius: 999px;
  border: 1px solid rgba(230, 185, 74, 0.35);
  background: rgba(230, 185, 74, 0.08);
  color: #ddd;
  font-size: 12px;
  small { color: #888; }
  button {
    border: none;
    background: none;
    color: #888;
    cursor: pointer;
    font-size: 13px;
    padding: 0 2px;
    &:hover { color: #ff8a8a; }
  }
`;

const Unsaved = styled.span`
  font-size: 12px;
  color: ${U.GOLD};
`;

const Footer = styled.div`
  position: sticky;
  bottom: 0;
  margin-top: auto;
  padding: 14px 0;
  background: linear-gradient(to top, #18181d 70%, transparent);
  border-top: 1px solid #ffffff10;
`;

export default function Quests() {
  const [quests, setQuests] = useState([]);
  const [npcs, setNpcs] = useState([]);
  const [loaded, setLoaded] = useState(false);
  // "list" (Available quests) or "new" (New quest), from the rail.
  const [view, setView] = useState("list");
  const [draft, setDraft] = useState(null);
  // Pictures chosen but not uploaded yet, per slot: { file, url }.
  const [pending, setPending] = useState({ portrait: null, chatbox: null });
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
  useEffect(() => () => {
    for (const p of Object.values(pending)) if (p) URL.revokeObjectURL(p.url);
  }, [pending]);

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
    setPending({ portrait: null, chatbox: null });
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

  const switchKind = (i, kind) => {
    const o = draft.objectives[i];
    if (o.kind === kind) return;
    if (kind === "single") {
      const used = o.steps.filter((t) => !isBlankTask(t)).length;
      if (used > 1 && !window.confirm(`Turn this chain back into a single objective? Only its first step is kept; the other ${used - 1} will be removed.`)) return;
    }
    setObjective(i, kind === "chain" ? toChain(o) : toSingle(o));
  };

  const chooseFile = (slot, file) => {
    if (!file) return;
    if (!["image/png", "image/webp"].includes(file.type)) {
      setError("Only PNG or WebP images are supported.");
      return;
    }
    setError(null);
    setPending((p) => ({ ...p, [slot]: { file, url: URL.createObjectURL(file) } }));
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
      for (const slot of ["portrait", "chatbox"]) {
        if (pending[slot]) ({ quest } = await uploadQuestImage(quest.id, slot, pending[slot].file));
      }
      await load();
      setDraft(fromQuest({ ...quest, prerequisites }));
      setView("list");
      setPending({ portrait: null, chatbox: null });
      setDirty(false);
      setSaved(draft.isNew ? "Quest created." : "Saved.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const COLUMN = { portrait: "portrait_url", chatbox: "chatbox_url" };
  const dropImage = async (slot) => {
    if (pending[slot]) { setPending((p) => ({ ...p, [slot]: null })); return; }
    if (!draft[COLUMN[slot]]) return;
    setBusy(true);
    try {
      const { quest } = await removeQuestImage(draft.id, slot);
      await load();
      setDraft((d) => ({ ...d, [COLUMN[slot]]: quest[COLUMN[slot]] }));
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
  const portraitUrl = pending.portrait?.url || draft?.portrait_url || null;
  const chatboxUrl = pending.chatbox?.url || draft?.chatbox_url || null;
  const npcPortrait = startNpc?.portrait_url || startNpc?.image_url || null;
  const otherQuests = draft ? quests.filter((q) => q.id !== draft.id && !draft.prerequisites.includes(q.id)) : [];

  const npcSelect = (value, onChange, noneLabel) => (
    <U.Select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{noneLabel}</option>
      {npcs.map((n) => (
        <option key={n.id} value={n.id}>{n.name}{n.title ? ` (${n.title})` : ""}{n.is_active ? "" : " — hidden"}</option>
      ))}
    </U.Select>
  );

  /** Type, what to do, amount, hint and NPC (+ what they say) — one task. */
  const renderTask = (t, onChange) => {
    const npc = npcById.get(t.npc_id);
    return (
      <U.Grid $cols={6}>
        <U.Field>Type
          <U.Select value={t.type || ""} disabled>
            <option value="">No types yet</option>
          </U.Select>
        </U.Field>
        <U.Field $span={4}>What to do
          <U.Input value={t.description} maxLength={200} onChange={(e) => onChange({ description: e.target.value })} />
        </U.Field>
        <U.Field>Amount
          <U.Input type="number" min={1} max={100000} value={t.amount} onChange={(e) => onChange({ amount: e.target.value })} />
        </U.Field>
        <U.Field $span={2}>NPC
          {npcSelect(t.npc_id, (id) => onChange({ npc_id: id }), "No NPC")}
        </U.Field>
        {npc && (
          <U.Field $span={6}>What {npc.name} says
            <U.TextArea $rows={3} maxLength={1000} value={t.npc_text} onChange={(e) => onChange({ npc_text: e.target.value })} />
          </U.Field>
        )}
      </U.Grid>
    );
  };

  const renderList = () => (
    <>
      {quests.length === 0 && (
        <U.Empty>
          No quests yet.{" "}
          <a href="#new" onClick={(e) => { e.preventDefault(); open(null, "new"); }} style={{ color: U.GOLD }}>Write the first one</a>.
        </U.Empty>
      )}
      {byCategory.filter((c) => c.quests.length).map((c) => (
        <div key={c.key}>
          <U.GroupLabel>{c.label} <span style={{ color: "#555" }}>({c.quests.length})</span></U.GroupLabel>
          {c.quests.map((q) => {
            const from = npcName(q.start_npc_id);
            const to = npcName(q.end_npc_id);
            return (
              <QuestRow key={q.id} $muted={!q.is_active} onClick={() => open(q, "list")}>
                <strong>{q.title}</strong>
                <em>{q.is_active ? `Level ${q.min_level}+` : "Off"}</em>
                <span>
                  {from ? `Starts with ${from}` : "Starts in the quest list"}
                  {" · "}{to ? `ends with ${to}` : "claimed in the quest list"}
                  {" · "}{q.objectives.length} objective{q.objectives.length === 1 ? "" : "s"}
                  {q.prerequisites.length > 0 && ` · needs ${q.prerequisites.length} quest${q.prerequisites.length === 1 ? "" : "s"}`}
                </span>
              </QuestRow>
            );
          })}
        </div>
      ))}
    </>
  );

  const renderEditor = () => (
    <>
      {!draft.isNew && <BackLink onClick={() => open(null, "list")}>← All quests</BackLink>}

      <Tabs>
        {CATEGORIES.map((c) => (
          <Tab key={c.key} $active={draft.category === c.key} onClick={() => set({ category: c.key })}>{c.label}</Tab>
        ))}
      </Tabs>

      {error && <U.ErrMsg style={{ marginTop: 10 }}>{error}</U.ErrMsg>}

      <U.Section>
        <U.SectionTitle>Quest</U.SectionTitle>
        <U.Grid $cols={4}>
          <U.Field $span={3}>Title
            <U.Input value={draft.title} maxLength={80} onChange={(e) => set({ title: e.target.value })} />
          </U.Field>
          <U.Field>&nbsp;
            <U.Check title="Ready to be given to players once quests are in the game">
              <input type="checkbox" checked={draft.is_active} onChange={(e) => set({ is_active: e.target.checked })} /> Active
            </U.Check>
          </U.Field>
        </U.Grid>
      </U.Section>

      <U.Section>
        <U.SectionTitle>Start and finish</U.SectionTitle>
        <Columns>
          {[
            {
              side: "start",
              label: "Starting NPC",
              none: "No starting NPC",
              noneNote: "The quest just shows in the quest list.",
              npc: startNpc,
              saysLabel: "says when offering the quest",
            },
            {
              side: "end",
              label: "Ending NPC",
              none: "No ending NPC",
              noneNote: "The rewards are claimed from the quest list.",
              npc: endNpc,
              saysLabel: "says when you come back",
            },
          ].map(({ side, label, none, noneNote, npc, saysLabel }) => (
            <div key={side}>
              <U.Field>{label}
                {npcSelect(draft[`${side}_npc_id`], (id) => set({ [`${side}_npc_id`]: id }), none)}
              </U.Field>
              {!npc ? (
                <U.Hint style={{ marginTop: 8 }}>{noneNote}</U.Hint>
              ) : (
                <>
                  <U.Field style={{ marginTop: 10 }}>What {npc.name} {saysLabel}
                    <U.TextArea
                      $rows={4}
                      maxLength={1000}
                      value={draft[`${side}_text`]}
                      onChange={(e) => set({ [`${side}_text`]: e.target.value })}
                    />
                  </U.Field>
                  <Answers>
                    <U.Field>Positive answer
                      <U.Input value={draft[`${side}_accept`]} maxLength={60} onChange={(e) => set({ [`${side}_accept`]: e.target.value })} />
                    </U.Field>
                    <U.Field>Negative answer
                      <U.Input value={draft[`${side}_decline`]} maxLength={60} onChange={(e) => set({ [`${side}_decline`]: e.target.value })} />
                    </U.Field>
                  </Answers>
                </>
              )}
            </div>
          ))}
        </Columns>
        {npcs.length === 0 && <U.Hint style={{ marginTop: 8 }}>No NPCs yet — add some in the NPCs tab first.</U.Hint>}
      </U.Section>

      <U.Section>
        <U.SectionTitle>Requirements</U.SectionTitle>
        <U.Grid $cols={4}>
          <U.Field>Required level
            <U.Input type="number" min={1} max={999} value={draft.min_level} onChange={(e) => set({ min_level: e.target.value })} />
          </U.Field>
          <U.Field as="div" $span={3}>Quests that must be finished first
            <div>
              {draft.prerequisites.length > 0 && (
                <Chips>
                  {draft.prerequisites.map((id) => {
                    const q = questById.get(id);
                    return (
                      <Chip key={id}>
                        {q?.title || "Deleted quest"} {q && <small>{CATEGORY_LABEL[q.category]}</small>}
                        <button title="Remove" onClick={() => set({ prerequisites: draft.prerequisites.filter((p) => p !== id) })}>✕</button>
                      </Chip>
                    );
                  })}
                </Chips>
              )}
              <U.Select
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
              </U.Select>
            </div>
          </U.Field>
        </U.Grid>
      </U.Section>

      <U.Section>
        <U.SectionTitle>
          Objectives
          <U.Btn onClick={() => set({ objectives: [...draft.objectives, blankObjective()] })} disabled={draft.objectives.length >= 20}>+ Add objective</U.Btn>
        </U.SectionTitle>
        <U.Hint style={{ marginBottom: 6 }}>Objective types aren't set up yet — for now, describe what the player has to do.</U.Hint>
        {draft.objectives.map((o, i) => (
          <Objective key={o.id}>
            <ObjectiveHead>
              <span>Objective {i + 1}</span>
              <KindSwitch role="group" aria-label="Objective kind">
                <button type="button" aria-pressed={o.kind === "single"} onClick={() => switchKind(i, "single")}>Single</button>
                <button type="button" aria-pressed={o.kind === "chain"} onClick={() => switchKind(i, "chain")}>Chain</button>
              </KindSwitch>
              <U.Btn
                $danger
                title="Remove objective"
                style={{ marginLeft: "auto" }}
                disabled={draft.objectives.length === 1 && isBlankObjective(o)}
                onClick={() => set({ objectives: draft.objectives.length === 1 ? [blankObjective()] : draft.objectives.filter((_, j) => j !== i) })}
              >
                ✕
              </U.Btn>
            </ObjectiveHead>

            <U.Field style={{ marginBottom: 10 }}>Hint — shown under the quest title in the quest list
              <U.Input value={o.hint} maxLength={300} onChange={(e) => setObjective(i, { hint: e.target.value })} />
            </U.Field>

            {o.kind === "single" ? (
              renderTask(o, (patch) => setObjective(i, patch))
            ) : (
              <>
                <U.Hint style={{ margin: "4px 0 2px" }}>Every step must be done, in order, before the next objective unlocks.</U.Hint>
                <Steps>
                  {o.steps.map((t, k) => (
                    <Step key={t.id}>
                      <ObjectiveHead>
                        <span>Step {k + 1}</span>
                        <U.Btn
                          $danger
                          title="Remove step"
                          style={{ marginLeft: "auto" }}
                          disabled={o.steps.length === 1}
                          onClick={() => setObjective(i, { steps: o.steps.filter((_, j) => j !== k) })}
                        >
                          ✕
                        </U.Btn>
                      </ObjectiveHead>
                      {renderTask(t, (patch) => setStep(i, k, patch))}
                    </Step>
                  ))}
                  <U.Btn
                    style={{ marginTop: 10 }}
                    disabled={o.steps.length >= 20}
                    onClick={() => setObjective(i, { steps: [...o.steps, blankTask()] })}
                  >
                    + Add step
                  </U.Btn>
                </Steps>
              </>
            )}
          </Objective>
        ))}
      </U.Section>

      <U.Section>
        <U.SectionTitle>Conversation pictures</U.SectionTitle>
        <Columns>
          <ImageSlot
            title="NPC picture"
            url={portraitUrl}
            fallback={npcPortrait}
            pending={!!pending.portrait}
            busy={busy}
            onChoose={(file) => chooseFile("portrait", file)}
            onRemove={() => dropImage("portrait")}
            fallbackNote={startNpc ? `None: ${startNpc.name}'s own conversation picture is used${npcPortrait ? " (faded here)" : ""}.` : "None: the NPC's own conversation picture is used."}
            hint="Shown behind the chat box in this quest's conversations — e.g. the NPC looking worried, or holding something."
          />
          <ImageSlot
            title="Chat box"
            url={chatboxUrl}
            wide
            pending={!!pending.chatbox}
            busy={busy}
            onChoose={(file) => chooseFile("chatbox", file)}
            onRemove={() => dropImage("chatbox")}
            fallbackNote="None: the normal chat box is used."
            hint="Artwork for the chat box itself in this quest's conversations. A wide transparent PNG/WebP works best."
          />
        </Columns>
      </U.Section>

      <Footer>
        <U.Actions>
          <U.Btn $primary disabled={busy || !draft.title.trim()} onClick={save}>
            {busy ? "Saving…" : draft.isNew ? "Create quest" : "Save changes"}
          </U.Btn>
          {!draft.isNew && <U.Btn $danger disabled={busy} onClick={remove}>Delete quest</U.Btn>}
          {dirty && !busy && <Unsaved>Unsaved changes</Unsaved>}
          {saved && <U.OkMsg>{saved}</U.OkMsg>}
        </U.Actions>
      </Footer>
    </>
  );

  return (
    <U.Page>
      <U.Header>
        <U.PageTitle>Quests <U.Count>({quests.length})</U.Count></U.PageTitle>
      </U.Header>

      {!loaded && <U.Empty>Loading…</U.Empty>}
      {loaded && !draft && error && <U.ErrMsg>{error}</U.ErrMsg>}

      {loaded && (
        <U.Split>
          <Rail>
            <U.ListItem $active={view === "list"} onClick={() => open(null, "list")}>
              Available quests <small>{quests.length}</small>
            </U.ListItem>
            <U.ListItem $active={view === "new"} onClick={() => view !== "new" && open(null, "new")}>
              + New quest
            </U.ListItem>
          </Rail>
          <Main>{draft ? renderEditor() : renderList()}</Main>
        </U.Split>
      )}
    </U.Page>
  );
}
