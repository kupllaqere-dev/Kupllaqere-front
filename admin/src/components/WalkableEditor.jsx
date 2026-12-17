import { useEffect, useRef, useState } from "react";
import styled from "styled-components";
import { GOLD } from "./editorUi";
import { pointInPolygon } from "./polygon";

/**
 * A map drawn to scale with its walkable zones on top, to draw and reshape.
 *
 * Zones are polygons of [x, y] points stored as fractions of the map's width
 * and height — exactly what the game reads. Everything outside every zone is
 * dimmed, so what's bright is where players can walk.
 *
 *   Select a zone        click inside it
 *   Move a point         drag it
 *   Add a point          drag one of the small hollow dots between two points
 *   Remove a point       right-click it (a zone keeps at least 3)
 *   Move a whole zone    drag inside the selected zone
 *   Draw a zone          (drawing mode) click to drop points; click the first
 *                        point, double-click or press Enter to close it
 */

const WALK = "#62d38e";
const ZOOMS = [1, 2, 3, 4, 6, 8];
const CLOSE_RADIUS = 10; // screen px — clicking this near the first point closes a new zone

const round4 = (n) => Math.round(n * 10000) / 10000;
const clamp01 = (n) => Math.min(1, Math.max(0, n));

const Tools = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 12px;
  margin: 0 0 8px;
  font-size: 12px;
  color: #888;
`;

const ZoomBtn = styled.button`
  padding: 3px 9px;
  border-radius: 6px;
  border: 1px solid ${({ $active }) => ($active ? GOLD : "#ffffff18")};
  background: ${({ $active }) => ($active ? "rgba(230, 185, 74, 0.15)" : "transparent")};
  color: ${({ $active }) => ($active ? GOLD : "#ccc")};
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
`;

const Frame = styled.div`
  position: relative;
  border-radius: 10px;
  border: 1px solid #ffffff18;
  background: #0f0f13;
  overflow: auto;
  max-height: 72vh;
`;

const Canvas = styled.div`
  position: relative;
  user-select: none;
  touch-action: none;
  cursor: ${({ $drawing }) => ($drawing ? "crosshair" : "default")};
`;

const MapImage = styled.img`
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: fill;
  pointer-events: none;
`;

const NoArt = styled.div`
  position: absolute;
  inset: 0;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding-top: 16px;
  color: #666;
  font-size: 13px;
  background:
    linear-gradient(#ffffff08 1px, transparent 1px) 0 0 / 40px 40px,
    linear-gradient(90deg, #ffffff08 1px, transparent 1px) 0 0 / 40px 40px,
    #17171c;
`;

const Svg = styled.svg`
  position: absolute;
  inset: 0;
  overflow: visible;
`;

/** Width of an element, kept up to date as the window or layout changes. */
function useWidth(ref) {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return width;
}

export default function WalkableEditor({
  map,
  imageSrc,
  zones,
  selected,
  onSelect,
  onEdit,        // (nextZones) — a change in progress; no undo step
  onCheckpoint,  // () — remember the current zones as an undo step
  drawing,       // points of the zone being drawn, or null when not drawing
  onDrawingChange,
  onFinishDrawing,
}) {
  const [zoom, setZoom] = useState(1);
  const [hover, setHover] = useState(null); // cursor, as fractions, while drawing
  const frameRef = useRef(null);
  const canvasRef = useRef(null);
  const drag = useRef(null);

  const available = useWidth(frameRef);
  const aspect = map.width / map.height;
  const fitHeight = available ? Math.min(available / aspect, window.innerHeight * 0.68) : 0;
  const viewHeight = Math.round(fitHeight * zoom);
  const width = Math.round(viewHeight * aspect);

  // A different map always starts fully visible.
  const [zoomMap, setZoomMap] = useState(map.id);
  if (zoomMap !== map.id) {
    setZoomMap(map.id);
    setZoom(1);
  }

  // Mouse wheel scrolls a wide map sideways when there's nothing to scroll vertically.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return undefined;
    const onWheel = (e) => {
      if (e.shiftKey || frame.scrollHeight > frame.clientHeight + 1) return;
      if (frame.scrollWidth <= frame.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      frame.scrollLeft += e.deltaY;
    };
    frame.addEventListener("wheel", onWheel, { passive: false });
    return () => frame.removeEventListener("wheel", onWheel);
  }, []);

  // Zoom keeps the centre of the view where it was.
  function changeZoom(next) {
    const frame = frameRef.current;
    if (frame && width) {
      const cx = (frame.scrollLeft + frame.clientWidth / 2) / width;
      const cy = (frame.scrollTop + frame.clientHeight / 2) / viewHeight;
      requestAnimationFrame(() => {
        const w = Math.round(fitHeight * next * aspect);
        const h = Math.round(fitHeight * next);
        frame.scrollLeft = cx * w - frame.clientWidth / 2;
        frame.scrollTop = cy * h - frame.clientHeight / 2;
      });
    }
    setZoom(next);
  }

  /** Pointer position as map fractions (clamped to the map). */
  function toFrac(e) {
    const rect = canvasRef.current.getBoundingClientRect();
    return [round4(clamp01((e.clientX - rect.left) / rect.width)), round4(clamp01((e.clientY - rect.top) / rect.height))];
  }

  const S = (p) => [p[0] * width, p[1] * viewHeight]; // fraction -> screen px
  const replaceZone = (zi, poly) => zones.map((z, i) => (i === zi ? poly : z));

  function onPointerDown(e) {
    if (!width) return;
    const p = toFrac(e);
    const t = e.target.dataset;

    if (drawing) {
      if (e.button !== 0) return;
      const first = drawing[0];
      if (first && drawing.length >= 3) {
        const [fx, fy] = S(first);
        const [px, py] = S(p);
        if (Math.hypot(fx - px, fy - py) <= CLOSE_RADIUS) {
          onFinishDrawing();
          return;
        }
      }
      onDrawingChange([...drawing, p]);
      return;
    }

    const zi = t.zone != null ? Number(t.zone) : null;

    // Right-click a point: remove it.
    if (e.button === 2) {
      if (t.vertex != null && zones[zi].length > 3) {
        onCheckpoint();
        onEdit(replaceZone(zi, zones[zi].filter((_, i) => i !== Number(t.vertex))));
      }
      return;
    }
    if (e.button !== 0) return;

    if (t.vertex != null) {
      onCheckpoint();
      onSelect(zi);
      drag.current = { type: "vertex", zi, vi: Number(t.vertex) };
    } else if (t.mid != null) {
      // Pull a new point out of the middle of an edge.
      const at = Number(t.mid) + 1;
      onCheckpoint();
      const poly = [...zones[zi]];
      poly.splice(at, 0, p);
      onEdit(replaceZone(zi, poly));
      drag.current = { type: "vertex", zi, vi: at };
    } else if (zi != null) {
      if (zi === selected) {
        onCheckpoint();
        drag.current = { type: "move", zi, start: p, orig: zones[zi] };
      } else {
        onSelect(zi);
      }
    } else {
      onSelect(null);
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e) {
    if (!width) return;
    const p = toFrac(e);
    if (drawing) {
      setHover(p);
      return;
    }
    const d = drag.current;
    if (!d) return;
    if (d.type === "vertex") {
      onEdit(replaceZone(d.zi, zones[d.zi].map((q, i) => (i === d.vi ? p : q))));
    } else {
      // Move the whole zone, stopping at the map's edges.
      const xs = d.orig.map((q) => q[0]);
      const ys = d.orig.map((q) => q[1]);
      const dx = Math.min(1 - Math.max(...xs), Math.max(-Math.min(...xs), p[0] - d.start[0]));
      const dy = Math.min(1 - Math.max(...ys), Math.max(-Math.min(...ys), p[1] - d.start[1]));
      onEdit(replaceZone(d.zi, d.orig.map(([x, y]) => [round4(x + dx), round4(y + dy)])));
    }
  }

  const endDrag = () => { drag.current = null; };

  const poly = (pts) => pts.map((q) => S(q).join(",")).join(" ");
  const sel = selected != null ? zones[selected] : null;

  return (
    <div>
      <Tools>
        <span>Zoom</span>
        {ZOOMS.map((z) => (
          <ZoomBtn key={z} $active={zoom === z} onClick={() => changeZoom(z)}>{z === 1 ? "Fit" : `${z}×`}</ZoomBtn>
        ))}
        <span style={{ marginLeft: "auto" }}>
          {drawing
            ? "Click to drop points · click the first point, double-click or Enter to finish · Esc cancels"
            : "Drag points to move · drag hollow dots to add · right-click a point to remove · drag inside a selected zone to move it"}
        </span>
      </Tools>

      <Frame ref={frameRef}>
        {width > 0 && (
          <Canvas
            ref={canvasRef}
            $drawing={!!drawing}
            style={{ width, height: viewHeight }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onPointerLeave={() => setHover(null)}
            onDoubleClick={() => { if (drawing && drawing.length >= 3) onFinishDrawing(); }}
            onContextMenu={(e) => e.preventDefault()}
          >
            {imageSrc ? (
              <MapImage src={imageSrc} alt={map.label} draggable={false} />
            ) : (
              <NoArt>{map.label} is drawn in code — zones are still exact, there's just no picture.</NoArt>
            )}

            <Svg width={width} height={viewHeight}>
              <defs>
                <mask id="walkable-mask">
                  <rect width={width} height={viewHeight} fill="white" />
                  {zones.map((z, i) => <polygon key={i} points={poly(z)} fill="black" />)}
                </mask>
              </defs>

              {/* Dim everything players can't reach. */}
              {zones.length > 0 && (
                <rect width={width} height={viewHeight} fill="rgba(0,0,0,0.5)" mask="url(#walkable-mask)" pointerEvents="none" />
              )}

              {zones.map((z, i) => (
                <polygon
                  key={i}
                  data-zone={i}
                  points={poly(z)}
                  fill={i === selected ? "rgba(230, 185, 74, 0.16)" : "rgba(98, 211, 142, 0.10)"}
                  stroke={i === selected ? GOLD : WALK}
                  strokeWidth={i === selected ? 2 : 1.5}
                  strokeLinejoin="round"
                  style={{ cursor: drawing ? "crosshair" : i === selected ? "move" : "pointer" }}
                />
              ))}

              {zones.map((z, i) => {
                const [cx, cy] = S([z.reduce((s, q) => s + q[0], 0) / z.length, z.reduce((s, q) => s + q[1], 0) / z.length]);
                return (
                  <text key={i} x={cx} y={cy} textAnchor="middle" dominantBaseline="middle" fontSize="13" fontWeight="700"
                    fill={i === selected ? GOLD : "#e8fff0"} stroke="rgba(0,0,0,0.6)" strokeWidth="3" paintOrder="stroke" pointerEvents="none">
                    {i + 1}
                  </text>
                );
              })}

              {/* Handles for the selected zone: points, and "add a point" dots between them. */}
              {sel && !drawing && sel.map((q, i) => {
                const a = S(q);
                const b = S(sel[(i + 1) % sel.length]);
                return (
                  <circle key={`m${i}`} data-zone={selected} data-mid={i} cx={(a[0] + b[0]) / 2} cy={(a[1] + b[1]) / 2} r={4.5}
                    fill="rgba(0,0,0,0.5)" stroke={GOLD} strokeWidth={1.5} style={{ cursor: "copy" }} />
                );
              })}
              {sel && !drawing && sel.map((q, i) => {
                const [x, y] = S(q);
                return (
                  <circle key={`v${i}`} data-zone={selected} data-vertex={i} cx={x} cy={y} r={6}
                    fill={GOLD} stroke="#1c1406" strokeWidth={1.5} style={{ cursor: "grab" }} />
                );
              })}

              {/* The zone being drawn. */}
              {drawing && drawing.length > 0 && (
                <g pointerEvents="none">
                  <polyline
                    points={poly(hover ? [...drawing, hover] : drawing)}
                    fill={drawing.length >= 2 ? "rgba(230, 185, 74, 0.12)" : "none"}
                    stroke={GOLD}
                    strokeWidth={2}
                    strokeDasharray="6 4"
                  />
                  {drawing.map((q, i) => {
                    const [x, y] = S(q);
                    return <circle key={i} cx={x} cy={y} r={i === 0 ? CLOSE_RADIUS * 0.8 : 4.5}
                      fill={i === 0 ? "rgba(230, 185, 74, 0.35)" : GOLD} stroke={GOLD} strokeWidth={1.5} />;
                  })}
                </g>
              )}

              {/* Where players arrive. */}
              {map.spawn && (() => {
                const sp = [map.spawn.x, map.spawn.y];
                const [x, y] = S(sp);
                const ok = zones.length === 0 || zones.some((z) => pointInPolygon(sp[0], sp[1], z));
                const c = ok ? "#ffffff" : "#ff7a7a";
                return (
                  <g pointerEvents="none">
                    <circle cx={x} cy={y} r={5} fill={c} stroke="rgba(0,0,0,0.7)" strokeWidth={2} />
                    <text x={x} y={y - 10} textAnchor="middle" fontSize="11" fontWeight="700" fill={c}
                      stroke="rgba(0,0,0,0.7)" strokeWidth="3" paintOrder="stroke">Spawn</text>
                  </g>
                );
              })()}
            </Svg>
          </Canvas>
        )}
      </Frame>
    </div>
  );
}
