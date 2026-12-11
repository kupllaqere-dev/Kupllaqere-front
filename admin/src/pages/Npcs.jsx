import { useCallback, useEffect, useMemo, useState } from "react";
import styled from "styled-components";
import { API_BASE, getNpcs, saveNpc, deleteNpc, uploadNpcImage, removeNpcImage } from "../api/admin";
import NpcMapPicker from "../components/NpcMapPicker";
import ImageSlot from "../components/ImageSlot";
import * as U from "../components/editorUi";

/**
 * NPCs: who stands where, what they look like, and what they say when a
 * player clicks them. Saved NPCs appear in the game on the next map load.
 */

const slugify = (name) =>
  String(name || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);

const blankNpc = (mapId) => ({
  isNew: true,
  id: "",
  name: "",
  title: "",
  map_id: mapId || "plaza",
  x: null,
  y: null,
  image_url: null,
  image_height: 240,
  flip: false,
  idle_lines: [""],
  is_active: true,
});

const fromNpc = (n) => ({
  ...n,
  title: n.title || "",
  x: Number(n.x),
  y: Number(n.y),
  idle_lines: n.idle_lines?.length ? [...n.idle_lines] : [""],
});

const LineRow = styled.div`
  display: flex;
  gap: 8px;
  align-items: center;
  & + & { margin-top: 6px; }
  input { flex: 1; }
`;

const Unsaved = styled.span`
  font-size: 12px;
  color: ${U.GOLD};
`;

const EditorHead = styled.div`
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 4px;

  img { height: 44px; width: 44px; object-fit: contain; }
  h3 { margin: 0; font-size: 20px; color: #fff; }
`;

const Tabs = styled.div`
  display: flex;
  gap: 4px;
  margin: 14px 0 6px;
  border-bottom: 1px solid #ffffff14;
`;

const Tab = styled.button`
  position: relative;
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

// A small gold dot on a tab that still needs something (e.g. not placed yet).
const TabDot = styled.span`
  position: absolute;
  top: 8px;
  right: 6px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: ${U.GOLD};
`;

const Footer = styled.div`
  position: sticky;
  bottom: 0;
  padding: 14px 0;
  margin-top: 8px;
  background: linear-gradient(to top, #18181d 70%, transparent);
  border-top: 1px solid #ffffff10;
`;

const TABS = [
  { key: "info", label: "Info" },
  { key: "placement", label: "Placement" },
  { key: "dialogue", label: "Dialogue" },
];

const Slots = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
  @media (max-width: 1100px) { grid-template-columns: 1fr; }
`;

export default function Npcs() {
  const [npcs, setNpcs] = useState([]);
  const [maps, setMaps] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [draft, setDraft] = useState(null);
  // Images chosen but not uploaded yet, per slot: { file, url }.
  const [pending, setPending] = useState({ world: null, portrait: null });
  const [tab, setTab] = useState("info");
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await getNpcs();
      setNpcs(data.npcs);
      setMaps(data.maps);
      return data;
    } catch (e) {
      setError(e.message);
      return null;
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Previews are freed when they're replaced or dropped — not on every change,
  // which would break the other slot's preview.
  const clearPending = () =>
    setPending((p) => {
      for (const v of Object.values(p)) if (v) URL.revokeObjectURL(v.url);
      return { world: null, portrait: null };
    });

  const map = maps.find((m) => m.id === draft?.map_id);
  const sorted = useMemo(() => [...npcs].sort((a, b) => a.name.localeCompare(b.name)), [npcs]);

  const confirmLeave = () => !dirty || window.confirm("Discard your unsaved changes?");

  const pick = (npc) => {
    if (!confirmLeave()) return;
    setDraft(npc ? fromNpc(npc) : blankNpc(draft?.map_id));
    setTab("info");
    clearPending();
    setDirty(false);
    setError(null);
    setSaved(null);
  };

  const set = (patch) => {
    setDraft((d) => ({ ...d, ...patch }));
    setDirty(true);
    setSaved(null);
  };

  const chooseFile = (slot, file) => {
    if (!file) return;
    if (!["image/png", "image/webp"].includes(file.type)) {
      setError("Only PNG or WebP images are supported.");
      return;
    }
    setError(null);
    setPending((p) => {
      if (p[slot]) URL.revokeObjectURL(p[slot].url);
      return { ...p, [slot]: { file, url: URL.createObjectURL(file) } };
    });
    setDirty(true);
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      const id = draft.isNew ? draft.id || slugify(draft.name) : draft.id;
      if (draft.isNew && npcs.some((n) => n.id === id)) throw new Error(`The id "${id}" is already taken — change it.`);
      const payload = {
        name: draft.name,
        title: draft.title,
        map_id: draft.map_id,
        x: draft.x,
        y: draft.y,
        image_height: draft.image_height,
        flip: draft.flip,
        idle_lines: draft.idle_lines.map((l) => l.trim()).filter(Boolean),
        is_active: draft.is_active,
      };
      let { npc } = await saveNpc(id, payload);
      for (const slot of ["world", "portrait"]) {
        if (pending[slot]) ({ npc } = await uploadNpcImage(id, slot, pending[slot].file));
      }
      await load();
      setDraft(fromNpc(npc));
      clearPending();
      setDirty(false);
      setSaved("Saved — it shows up in the game the next time that map loads.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const COLUMN = { world: "image_url", portrait: "portrait_url" };
  const dropImage = async (slot) => {
    if (pending[slot]) {
      setPending((p) => {
        URL.revokeObjectURL(p[slot].url);
        return { ...p, [slot]: null };
      });
      return;
    }
    if (!draft[COLUMN[slot]]) return;
    setBusy(true);
    try {
      const { npc } = await removeNpcImage(draft.id, slot);
      await load();
      setDraft((d) => ({ ...d, [COLUMN[slot]]: npc[COLUMN[slot]] }));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(`Delete ${draft.name}? This can't be undone.`)) return;
    setBusy(true);
    try {
      await deleteNpc(draft.id);
      setDraft(null);
      setDirty(false);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const setLine = (i, value) => set({ idle_lines: draft.idle_lines.map((l, j) => (j === i ? value : l)) });
  const worldUrl = pending.world?.url || draft?.image_url || null;
  const portraitUrl = pending.portrait?.url || draft?.portrait_url || null;

  return (
    <U.Page>
      <U.Header>
        <U.PageTitle>NPCs <U.Count>({npcs.length})</U.Count></U.PageTitle>
        <U.Btn $primary onClick={() => pick(null)}>+ New NPC</U.Btn>
      </U.Header>

      {!loaded && <U.Empty>Loading…</U.Empty>}
      {!draft && error && <U.ErrMsg>{error}</U.ErrMsg>}

      {loaded && (
        <U.Split>
          <U.ListPane>
            {npcs.length === 0 && <U.Hint>No NPCs yet — add your first one.</U.Hint>}
            {sorted.map((n) => (
              <U.ListItem key={n.id} $active={draft?.id === n.id && !draft?.isNew} $muted={!n.is_active} onClick={() => pick(n)}>
                {n.image_url ? <img src={n.image_url} alt="" style={{ height: 22, width: 22, objectFit: "contain" }} /> : <span>🧍</span>}
                {n.name}
              </U.ListItem>
            ))}
          </U.ListPane>

          <U.EditorPane>
            {!draft ? (
              <U.Empty>Pick an NPC, or add a new one.</U.Empty>
            ) : (
              <>
                <EditorHead>
                  {worldUrl ? <img src={worldUrl} alt="" /> : <span style={{ fontSize: 30 }}>🧍</span>}
                  <h3>{draft.isNew ? draft.name || "New NPC" : draft.name}</h3>
                </EditorHead>
                <Tabs>
                  {TABS.map((t) => (
                    <Tab key={t.key} $active={tab === t.key} onClick={() => setTab(t.key)}>
                      {t.label}
                      {t.key === "placement" && draft.x == null && <TabDot title="Not placed yet" />}
                    </Tab>
                  ))}
                </Tabs>

                {error && <U.ErrMsg style={{ marginTop: 10 }}>{error}</U.ErrMsg>}

                {tab === "info" && (<>
                <U.Section>
                  <U.SectionTitle>Details</U.SectionTitle>
                  <U.Grid $cols={4}>
                    <U.Field>Name
                      <U.Input
                        value={draft.name}
                        maxLength={40}
                        onChange={(e) => set({ name: e.target.value, ...(draft.isNew && !draft.idEdited ? { id: slugify(e.target.value) } : {}) })}
                        placeholder="Luna"
                      />
                    </U.Field>
                    <U.Field>Title (optional)
                      <U.Input value={draft.title} maxLength={60} onChange={(e) => set({ title: e.target.value })} placeholder="Gardener" />
                    </U.Field>
                    <U.Field>Id
                      <U.Input
                        value={draft.id}
                        disabled={!draft.isNew}
                        onChange={(e) => set({ id: slugify(e.target.value), idEdited: true })}
                        title="Stable id the game uses for this NPC. Can't be changed after creating."
                      />
                    </U.Field>
                    <U.Field>&nbsp;
                      <U.Check><input type="checkbox" checked={draft.is_active} onChange={(e) => set({ is_active: e.target.checked })} /> Shown in the game</U.Check>
                    </U.Field>
                  </U.Grid>
                </U.Section>

                <U.Section>
                  <U.SectionTitle>Pictures</U.SectionTitle>
                  <Slots>
                    <ImageSlot
                      title="In the game"
                      url={worldUrl}
                      pending={!!pending.world}
                      flip={draft.flip}
                      busy={busy}
                      onChoose={(file) => chooseFile("world", file)}
                      onRemove={() => dropImage("world")}
                      fallbackNote="No picture: the default avatar is used."
                      hint="Transparent PNG/WebP works best. Empty borders are trimmed, so the bottom of the image is where the feet touch the ground."
                    >
                      <U.Field>Size in the world: {draft.image_height}px tall (maps are 1080px tall)
                        <input
                          type="range"
                          min={40}
                          max={900}
                          step={5}
                          value={draft.image_height}
                          onChange={(e) => set({ image_height: Number(e.target.value) })}
                          style={{ accentColor: U.GOLD }}
                        />
                      </U.Field>
                      <U.Check style={{ marginTop: 8 }}>
                        <input type="checkbox" checked={draft.flip} onChange={(e) => set({ flip: e.target.checked })} /> Mirror (face the other way)
                      </U.Check>
                    </ImageSlot>

                    <ImageSlot
                      title="In conversations"
                      url={portraitUrl}
                      fallback={worldUrl}
                      pending={!!pending.portrait}
                      busy={busy}
                      onChoose={(file) => chooseFile("portrait", file)}
                      onRemove={() => dropImage("portrait")}
                      fallbackNote={worldUrl ? "No portrait: the in-game picture (faded here) is shown behind the dialogue box." : "No portrait: a picture of the default avatar is shown."}
                      hint="Shown large behind the chat box when a player talks to this NPC — a close-up, bust or more detailed art works well."
                    />
                  </Slots>
                </U.Section>
                </>)}

                {tab === "placement" && (
                <U.Section>
                  <U.SectionTitle>Where they stand</U.SectionTitle>
                  <U.Field style={{ maxWidth: 240, marginBottom: 4 }}>Map
                    <U.Select value={draft.map_id} onChange={(e) => set({ map_id: e.target.value, x: null, y: null })}>
                      {maps.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                    </U.Select>
                  </U.Field>
                  {map && (
                    <NpcMapPicker
                      map={map}
                      apiBase={API_BASE}
                      npcs={npcs}
                      selected={{ ...draft, previewUrl: pending.world?.url }}
                      onPlace={({ x, y }) => set({ x, y })}
                    />
                  )}
                  {draft.x == null && <U.Hint style={{ marginTop: 6 }}>Not placed yet — click on the map.</U.Hint>}
                </U.Section>
                )}

                {tab === "dialogue" && (
                <U.Section>
                  <U.SectionTitle>
                    Dialogue lines
                    <U.Btn onClick={() => set({ idle_lines: [...draft.idle_lines, ""] })}>+ Add line</U.Btn>
                  </U.SectionTitle>
                  <U.Hint style={{ marginBottom: 10 }}>When a player clicks this NPC, one of these is picked at random.</U.Hint>
                  {draft.idle_lines.map((line, i) => (
                    <LineRow key={i}>
                      <U.Input
                        value={line}
                        maxLength={300}
                        placeholder={i === 0 ? "Isn't the Garden lovely today?" : "Another thing they might say…"}
                        onChange={(e) => setLine(i, e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") set({ idle_lines: [...draft.idle_lines.slice(0, i + 1), "", ...draft.idle_lines.slice(i + 1)] });
                        }}
                      />
                      <U.Btn $danger onClick={() => set({ idle_lines: draft.idle_lines.filter((_, j) => j !== i) })} disabled={draft.idle_lines.length === 1 && !line}>✕</U.Btn>
                    </LineRow>
                  ))}
                </U.Section>
                )}

                <Footer>
                  <U.Actions>
                    <U.Btn $primary disabled={busy || !draft.name.trim() || draft.x == null} onClick={save}>
                      {busy ? "Saving…" : draft.isNew ? "Create NPC" : "Save changes"}
                    </U.Btn>
                    {!draft.isNew && <U.Btn $danger disabled={busy} onClick={remove}>Delete NPC</U.Btn>}
                    {dirty && !busy && <Unsaved>Unsaved changes</Unsaved>}
                    {saved && <U.OkMsg>{saved}</U.OkMsg>}
                    {draft.x == null && !busy && (
                      <U.Hint>
                        Place the NPC in the <a href="#placement" onClick={(e) => { e.preventDefault(); setTab("placement"); }} style={{ color: U.GOLD }}>Placement</a> tab to save.
                      </U.Hint>
                    )}
                  </U.Actions>
                </Footer>
              </>
            )}
          </U.EditorPane>
        </U.Split>
      )}
    </U.Page>
  );
}
