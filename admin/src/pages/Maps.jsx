import { useCallback, useEffect, useRef, useState } from "react";
import styled from "styled-components";
import * as U from "../components/editorUi";
import WalkableEditor from "../components/WalkableEditor";
import { pointInPolygon } from "../components/polygon";
import { API_BASE, getMapZones, saveMapZones, resetMapZones } from "../api/admin";

/**
 * Map manager: pick a map and draw where players can walk on it.
 *
 * A map with saved zones uses them in the game (fv-game MapManager, loaded on
 * every map load). A map without falls back to its built-in collision: the
 * Garden's colliders.json, the Mine/Farm floors, or nowhere-is-blocked. The
 * editor opens on that built-in shape so it can be used as a starting point.
 */

const HISTORY_LIMIT = 100;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const round4 = (n) => Math.round(n * 10000) / 10000;

/** The collision a map has when nothing is saved for it, as fractions. */
async function builtInZones(map) {
  if (map.colliders) {
    const res = await fetch(`${API_BASE}${map.colliders}`);
    if (!res.ok) throw new Error(`Couldn't load ${map.colliders}`);
    const data = await res.json();
    return (data.walkableZones || []).map((z) =>
      z.points.map(([x, y]) => [round4(Math.min(1, Math.max(0, x / map.width))), round4(Math.min(1, Math.max(0, y / map.height)))])
    );
  }
  if (map.floorTop != null) {
    const top = round4(map.floorTop / map.height);
    return [[[0, top], [1, top], [1, 1], [0, 1]]];
  }
  return [];
}

const ZoneRow = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  font-size: 13px;
  color: ${({ $active }) => ($active ? "#fff" : "#bbb")};
  background: ${({ $active }) => ($active ? "rgba(230, 185, 74, 0.10)" : "transparent")};
  box-shadow: ${({ $active }) => ($active ? `inset 2px 0 0 ${U.GOLD}` : "none")};
  border-radius: 6px;
  cursor: pointer;
  & + & { border-top: 1px solid #ffffff0c; }
  &:hover { background: rgba(255, 255, 255, 0.04); }
  small { color: #666; }
  button { margin-left: auto; }
`;

const Status = styled.span`
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.6px;
  text-transform: uppercase;
  padding: 2px 8px;
  border-radius: 10px;
  color: ${({ $custom }) => ($custom ? "#1c1406" : "#aaa")};
  background: ${({ $custom }) => ($custom ? U.GOLD : "#ffffff12")};
`;

const Warn = styled.div`
  margin-top: 10px;
  padding: 8px 12px;
  border-radius: 8px;
  font-size: 12.5px;
  color: #ffb3b3;
  background: rgba(255, 80, 80, 0.08);
`;

const Bar = styled(U.Actions)`
  flex-wrap: wrap;
  margin-bottom: 12px;
`;

export default function Maps() {
  const [maps, setMaps] = useState([]);
  const [saved, setSaved] = useState({}); // mapId -> { zones, updated_at }
  const [loaded, setLoaded] = useState(false);
  const [mapId, setMapId] = useState(null);
  const [zones, setZones] = useState([]);
  const [baseline, setBaseline] = useState([]); // what's in effect in the game right now
  const [selected, setSelected] = useState(null);
  const [drawing, setDrawing] = useState(null);
  const [history, setHistory] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [okMsg, setOkMsg] = useState(null);

  const map = maps.find((m) => m.id === mapId);
  const isCustom = !!saved[mapId];
  const dirty = !same(zones, baseline);

  const load = useCallback(async () => {
    try {
      const data = await getMapZones();
      setMaps(data.maps);
      setSaved(data.zones);
      return data;
    } catch (e) {
      setError(e.message);
      return null;
    } finally {
      setLoaded(true);
    }
  }, []);

  /** Opens a map in the editor: its saved zones, or its built-in collision. */
  const open = useCallback(async (m, savedZones) => {
    setMapId(m.id);
    setSelected(null);
    setDrawing(null);
    setHistory([]);
    setError(null);
    setOkMsg(null);
    let start = savedZones[m.id]?.zones;
    if (!start) {
      try {
        start = await builtInZones(m);
      } catch (e) {
        setError(e.message);
        start = [];
      }
    }
    setZones(start);
    setBaseline(start);
  }, []);

  useEffect(() => {
    load().then((data) => { if (data?.maps.length) open(data.maps[0], data.zones); });
  }, [load, open]);

  const pick = (m) => {
    if (m.id === mapId) return;
    if (dirty && !window.confirm("Discard your unsaved changes to this map?")) return;
    open(m, saved);
  };

  // --- editing -------------------------------------------------------------

  const checkpoint = useCallback(() => {
    setHistory((h) => [...h.slice(-(HISTORY_LIMIT - 1)), zones]);
    setOkMsg(null);
  }, [zones]);

  const edit = (next) => setZones(next);

  const commit = (next) => {
    checkpoint();
    setZones(next);
  };

  const undo = useCallback(() => {
    if (!history.length) return;
    setZones(history[history.length - 1]);
    setHistory(history.slice(0, -1));
    setSelected(null);
  }, [history]);

  const finishDrawing = useCallback(() => {
    if (!drawing) return;
    // Double-clicking drops the same point twice; keep one of each.
    const pts = drawing.filter((p, i) => i === 0 || p[0] !== drawing[i - 1][0] || p[1] !== drawing[i - 1][1]);
    const last = pts[pts.length - 1];
    if (pts.length > 1 && last[0] === pts[0][0] && last[1] === pts[0][1]) pts.pop();
    setDrawing(null);
    if (pts.length < 3) {
      setError("A zone needs at least 3 points.");
      return;
    }
    setError(null);
    checkpoint();
    setZones((z) => [...z, pts]);
    setSelected(zones.length);
  }, [drawing, checkpoint, zones.length]);

  const deleteZone = useCallback((i) => {
    checkpoint();
    setZones((z) => z.filter((_, j) => j !== i));
    setSelected(null);
  }, [checkpoint]);

  // Keyboard: Ctrl+Z undo, Delete removes the selected zone, Enter/Esc for drawing.
  useEffect(() => {
    const onKey = (e) => {
      if (["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (drawing) setDrawing((d) => (d.length > 1 ? d.slice(0, -1) : d));
        else undo();
      } else if (e.key === "Enter" && drawing) {
        finishDrawing();
      } else if (e.key === "Escape") {
        if (drawing) setDrawing(null);
        else setSelected(null);
      } else if ((e.key === "Delete" || e.key === "Backspace") && selected != null && !drawing) {
        e.preventDefault();
        deleteZone(selected);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawing, selected, undo, finishDrawing, deleteZone]);

  // Warn before closing the tab with unsaved work.
  const dirtyRef = useRef(dirty);
  useEffect(() => { dirtyRef.current = dirty; }, [dirty]);
  useEffect(() => {
    const onUnload = (e) => { if (dirtyRef.current) e.preventDefault(); };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, []);

  // --- saving --------------------------------------------------------------

  const save = async () => {
    if (!zones.length && !window.confirm("With no zones, players can walk anywhere on this map. Save it like that?")) return;
    setBusy(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await saveMapZones(map.id, zones);
      setSaved((s) => ({ ...s, [map.id]: { zones: res.zones, updated_at: res.updated_at } }));
      setZones(res.zones);
      setBaseline(res.zones);
      setOkMsg("Saved — players get the new zones the next time they enter this map.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const discard = () => {
    if (!window.confirm("Discard your unsaved changes?")) return;
    checkpoint();
    setZones(baseline);
    setSelected(null);
    setDrawing(null);
  };

  const reset = async () => {
    if (!window.confirm(`Delete the saved zones for ${map.label}? It goes back to its built-in collision.`)) return;
    setBusy(true);
    setError(null);
    try {
      await resetMapZones(map.id);
      const next = { ...saved };
      delete next[map.id];
      setSaved(next);
      await open(map, next);
      setOkMsg("Reset — the map uses its built-in collision again.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const spawnOutside = map?.spawn && zones.length > 0 && !zones.some((z) => pointInPolygon(map.spawn.x, map.spawn.y, z));

  return (
    <U.Page>
      <U.Header>
        <U.PageTitle>Maps <U.Count>({maps.length})</U.Count></U.PageTitle>
      </U.Header>

      {!loaded && <U.Empty>Loading…</U.Empty>}
      {!map && error && <U.ErrMsg>{error}</U.ErrMsg>}

      {loaded && (
        <U.Split>
          <U.ListPane style={{ width: 220 }}>
            <U.GroupLabel>Walkable areas</U.GroupLabel>
            {maps.map((m) => (
              <U.ListItem key={m.id} $active={m.id === mapId} onClick={() => pick(m)}>
                {m.label}
                <small>{saved[m.id] ? `${saved[m.id].zones.length || "no"} zone${saved[m.id].zones.length === 1 ? "" : "s"}` : "built-in"}</small>
              </U.ListItem>
            ))}
          </U.ListPane>

          <U.EditorPane>
            {!map ? (
              <U.Empty>Pick a map.</U.Empty>
            ) : (
              <>
                <U.Header style={{ marginBottom: 10 }}>
                  <h3 style={{ margin: 0, color: "#fff" }}>{map.label}</h3>
                  <Status $custom={isCustom}>{isCustom ? "Custom zones" : "Built-in collision"}</Status>
                  {dirty && <Status>Unsaved changes</Status>}
                </U.Header>

                <Bar>
                  {drawing ? (
                    <>
                      <U.Btn $primary onClick={finishDrawing} disabled={drawing.length < 3}>Finish zone</U.Btn>
                      <U.Btn onClick={() => setDrawing(null)}>Cancel</U.Btn>
                    </>
                  ) : (
                    <U.Btn $primary onClick={() => { setSelected(null); setDrawing([]); }}>+ Draw zone</U.Btn>
                  )}
                  <U.Btn onClick={undo} disabled={!history.length || !!drawing}>Undo</U.Btn>
                  <U.Btn $danger onClick={() => deleteZone(selected)} disabled={selected == null || !!drawing}>Delete zone</U.Btn>
                  <U.Btn onClick={() => commit([])} disabled={!zones.length || !!drawing}>Clear all</U.Btn>
                  <span style={{ flex: 1 }} />
                  {isCustom && <U.Btn onClick={reset} disabled={busy}>Reset to built-in</U.Btn>}
                  <U.Btn onClick={discard} disabled={!dirty || busy}>Discard</U.Btn>
                  <U.Btn $primary onClick={save} disabled={busy || !!drawing || (!dirty && isCustom)}>
                    {busy ? "Saving…" : "Save"}
                  </U.Btn>
                </Bar>

                {error && <U.ErrMsg>{error}</U.ErrMsg>}
                {okMsg && <U.OkMsg style={{ marginBottom: 10 }}>{okMsg}</U.OkMsg>}

                <WalkableEditor
                  map={map}
                  imageSrc={map.image ? `${API_BASE}${map.image}` : null}
                  zones={zones}
                  selected={selected}
                  onSelect={setSelected}
                  onEdit={edit}
                  onCheckpoint={checkpoint}
                  drawing={drawing}
                  onDrawingChange={setDrawing}
                  onFinishDrawing={finishDrawing}
                />

                {spawnOutside && (
                  <Warn>
                    The spawn point is outside every zone. Players arriving here can walk freely until they step into a
                    zone — draw one around the spawn point.
                  </Warn>
                )}

                <U.Section>
                  <U.SectionTitle>Zones</U.SectionTitle>
                  {zones.length === 0 ? (
                    <U.Hint>No zones — players can walk anywhere on this map. Draw a zone to limit where they can go.</U.Hint>
                  ) : (
                    zones.map((z, i) => (
                      <ZoneRow key={i} $active={i === selected} onClick={() => setSelected(i)}>
                        Zone {i + 1} <small>{z.length} points</small>
                        <U.Btn $danger onClick={(e) => { e.stopPropagation(); deleteZone(i); }}>Delete</U.Btn>
                      </ZoneRow>
                    ))
                  )}
                  <U.Hint style={{ marginTop: 10 }}>
                    Players can stand anywhere inside any zone; overlapping zones join up. Built-in collision means the
                    map uses what the game ships with until you save. Ctrl+Z undoes, Delete removes the selected zone.
                  </U.Hint>
                </U.Section>
              </>
            )}
          </U.EditorPane>
        </U.Split>
      )}
    </U.Page>
  );
}
