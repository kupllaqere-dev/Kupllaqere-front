import { useEffect, useRef, useState } from "react";
import styled from "styled-components";
import { GOLD } from "./editorUi";

/**
 * The map an NPC stands on, drawn to scale, to click (or drag) where it
 * should stand. The point picked is under the NPC's feet; it's stored as
 * fractions of the map's width and height, exactly what the game uses.
 *
 * Every NPC is drawn at its in-game size (image_height is in world pixels and
 * maps are 1080 world pixels tall), so what you see here is what players see.
 */

const Frame = styled.div`
  position: relative;
  border-radius: 10px;
  border: 1px solid #ffffff18;
  background: #0f0f13;
  overflow-x: auto;
  overflow-y: hidden;
`;

const Canvas = styled.div`
  position: relative;
  cursor: crosshair;
  user-select: none;
  touch-action: none;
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
  align-items: center;
  justify-content: center;
  color: #666;
  font-size: 13px;
  background:
    linear-gradient(#ffffff08 1px, transparent 1px) 0 0 / 40px 40px,
    linear-gradient(90deg, #ffffff08 1px, transparent 1px) 0 0 / 40px 40px,
    #17171c;
`;

const Figure = styled.div`
  position: absolute;
  transform: translate(-50%, -100%);
  display: flex;
  flex-direction: column;
  align-items: center;
  pointer-events: none;
  opacity: ${({ $selected }) => ($selected ? 1 : 0.45)};
  filter: ${({ $selected }) => ($selected ? `drop-shadow(0 0 6px ${GOLD})` : "none")};
  z-index: ${({ $selected }) => ($selected ? 3 : 2)};

  img, svg {
    height: 100%;
    width: auto;
    transform: ${({ $flip }) => ($flip ? "scaleX(-1)" : "none")};
  }
`;

const Label = styled.span`
  position: absolute;
  top: 100%;
  margin-top: 4px;
  padding: 1px 6px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
  color: ${({ $selected }) => ($selected ? "#1c1406" : "#ddd")};
  background: ${({ $selected }) => ($selected ? GOLD : "rgba(0,0,0,0.6)")};
`;

const Feet = styled.div`
  position: absolute;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  background: ${GOLD};
  box-shadow: 0 0 0 3px rgba(230, 185, 74, 0.35);
  pointer-events: none;
  z-index: 4;
`;

const Tools = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 8px 0;
  font-size: 12px;
  color: #888;

  input[type="range"] { width: 160px; accent-color: ${GOLD}; }
`;

/** Stand-in for NPCs that use the default avatar instead of an uploaded image. */
function Silhouette() {
  return (
    <svg viewBox="0 0 40 100" preserveAspectRatio="xMidYMax meet">
      <circle cx="20" cy="13" r="10" fill="#cfc6b4" />
      <path d="M8 30 Q20 22 32 30 L35 66 L28 66 L27 98 L13 98 L12 66 L5 66 Z" fill="#cfc6b4" />
    </svg>
  );
}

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

// Whole-map thumbnail shown while zoomed in, with the visible part outlined.
const Overview = styled.div`
  position: relative;
  margin-bottom: 8px;
  border-radius: 8px;
  border: 1px solid #ffffff14;
  overflow: hidden;
  cursor: pointer;
  background: #17171c;
  touch-action: none;
`;

const ViewBox = styled.div`
  position: absolute;
  top: 0;
  bottom: 0;
  border: 2px solid ${GOLD};
  border-radius: 4px;
  background: rgba(230, 185, 74, 0.08);
  pointer-events: none;
`;

const Dot = styled.div`
  position: absolute;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  background: ${({ $selected }) => ($selected ? GOLD : "#ddd")};
  box-shadow: 0 0 0 2px rgba(0, 0, 0, 0.5);
  pointer-events: none;
`;

const ZOOMS = [1, 2, 3, 4, 6, 8];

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

export default function NpcMapPicker({ map, apiBase, npcs, selected, onPlace }) {
  const [zoom, setZoom] = useState(1);
  const frameRef = useRef(null);
  const canvasRef = useRef(null);
  const dragging = useRef(false);
  const overviewDragging = useRef(false);
  const [scroll, setScroll] = useState({ left: 0, visible: 0 });

  // Zoom 1 = the whole map fits the available width (never taller than 70% of
  // the window, so very narrow maps don't become enormous).
  const available = useWidth(frameRef);
  const aspect = map.width / map.height;
  const fitHeight = available ? Math.min(available / aspect, window.innerHeight * 0.7) : 0;
  const viewHeight = Math.round(fitHeight * zoom);
  const width = Math.round(viewHeight * aspect);
  const px = viewHeight / map.height; // screen px per world px

  // A different map always starts fully visible (adjusted during render, so
  // there's no frame drawn at the old zoom).
  const [zoomMap, setZoomMap] = useState(map.id);
  if (zoomMap !== map.id) {
    setZoomMap(map.id);
    setZoom(1);
  }

  // Keep the edited NPC in view when switching NPCs or zooming.
  const selX = selected?.x;
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    if (selX != null) frame.scrollLeft = Math.max(0, selX * width - frame.clientWidth / 2);
    setScroll({ left: frame.scrollLeft, visible: frame.clientWidth });
  }, [map.id, selected?.id, width]); // eslint-disable-line react-hooks/exhaustive-deps

  // Mouse wheel scrolls a zoomed map sideways (non-passive, so the page doesn't scroll instead).
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return undefined;
    const onWheel = (e) => {
      if (frame.scrollWidth <= frame.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      frame.scrollLeft += e.deltaY;
    };
    frame.addEventListener("wheel", onWheel, { passive: false });
    return () => frame.removeEventListener("wheel", onWheel);
  }, []);

  function place(e) {
    const rect = canvasRef.current.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    onPlace({ x: Math.round(x * 10000) / 10000, y: Math.round(y * 10000) / 10000 });
  }

  // Clicking the overview centres the zoomed view on that spot.
  function jump(e) {
    const frame = frameRef.current;
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    frame.scrollLeft = frac * width - frame.clientWidth / 2;
  }

  const figures = [
    ...npcs.filter((n) => n.id !== selected?.id && n.map_id === map.id),
    ...(selected && selected.map_id === map.id && selected.x != null ? [{ ...selected, isSelected: true }] : []),
  ];

  const mapSrc = map.image ? `${apiBase}${map.image}` : null;
  const zoomed = zoom > 1 && width > 0;

  return (
    <div>
      <Tools>
        <span>Zoom</span>
        {ZOOMS.map((z) => (
          <ZoomBtn key={z} $active={zoom === z} onClick={() => setZoom(z)}>{z === 1 ? "Fit" : `${z}×`}</ZoomBtn>
        ))}
        <span>Click or drag on the map to place the NPC's feet.{zoomed ? " Scroll or use the overview to move around." : ""}</span>
      </Tools>

      {zoomed && (
        <Overview
          style={{ height: Math.round(fitHeight) }}
          onPointerDown={(e) => {
            overviewDragging.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            jump(e);
          }}
          onPointerMove={(e) => { if (overviewDragging.current) jump(e); }}
          onPointerUp={() => { overviewDragging.current = false; }}
          onPointerCancel={() => { overviewDragging.current = false; }}
        >
          {mapSrc && <MapImage src={mapSrc} alt="" draggable={false} />}
          {figures.map((n) => (
            <Dot key={n.isSelected ? "__selected" : n.id} $selected={n.isSelected} style={{ left: `${n.x * 100}%`, top: `${n.y * 100}%` }} />
          ))}
          <ViewBox style={{ left: `${(scroll.left / width) * 100}%`, width: `${Math.min(100, (scroll.visible / width) * 100)}%` }} />
        </Overview>
      )}

      <Frame ref={frameRef} onScroll={(e) => setScroll({ left: e.currentTarget.scrollLeft, visible: e.currentTarget.clientWidth })}>
        {width > 0 && (
          <Canvas
            ref={canvasRef}
            style={{ width, height: viewHeight }}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              dragging.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              place(e);
            }}
            onPointerMove={(e) => { if (dragging.current) place(e); }}
            onPointerUp={() => { dragging.current = false; }}
            onPointerCancel={() => { dragging.current = false; }}
          >
            {mapSrc ? (
              <MapImage src={mapSrc} alt={map.label} draggable={false} />
            ) : (
              <NoArt>{map.label} is drawn in code — position is still exact, there's just no picture.</NoArt>
            )}

            {figures.map((n) => {
              const h = Math.max(6, (n.image_height || 240) * px);
              return (
                <Figure
                  key={n.isSelected ? "__selected" : n.id}
                  $selected={n.isSelected}
                  $flip={n.flip}
                  style={{ left: n.x * width, top: n.y * viewHeight, height: h }}
                >
                  {n.previewUrl || n.image_url ? <img src={n.previewUrl || n.image_url} alt="" draggable={false} /> : <Silhouette />}
                  <Label $selected={n.isSelected}>{n.name || "New NPC"}</Label>
                </Figure>
              );
            })}
            {selected && selected.map_id === map.id && selected.x != null && (
              <Feet style={{ left: selected.x * width, top: selected.y * viewHeight }} />
            )}
          </Canvas>
        )}
      </Frame>
    </div>
  );
}
