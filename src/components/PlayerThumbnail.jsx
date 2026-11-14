import { useEffect, useRef, useState } from "react";
import { avatarCompositor } from "../game/avatar/AvatarCompositor.js";
import { fetchAppearance, drawThumbnail } from "../game/avatar/avatarThumbnail.js";

export default function PlayerThumbnail({ playerName, gender: genderProp, outfit: outfitProp, skinColor: skinColorProp = null, size = 36 }) {
  const canvasRef = useRef(null);
  // Track which key the canvas was last drawn for
  const [drawnKey, setDrawnKey] = useState(null);
  const currentKey = `${playerName}|${genderProp}|${skinColorProp}|${size}|${JSON.stringify(outfitProp)}`;
  const ready = drawnKey === currentKey;

  useEffect(() => {
    let cancelled = false;

    (async () => {
      let gender    = genderProp;
      let outfit    = outfitProp;
      let skinColor = skinColorProp;

      if (!gender && playerName) {
        const data = await fetchAppearance(playerName);
        if (cancelled || !data) return;
        gender    = data.gender;
        outfit    = data.outfit;
        skinColor = data.skinColor;
      }
      if (!gender) return;

      const baked = await avatarCompositor.compositeIdle(gender, outfit ?? {}, skinColor);
      if (cancelled) return;

      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.ceil(window.devicePixelRatio || 2);
      const px = size * dpr;
      canvas.width = px;
      canvas.height = px;
      drawThumbnail(canvas.getContext("2d"), baked, px);
      setDrawnKey(currentKey);
    })().catch(() => {});

    return () => { cancelled = true; };
  }, [currentKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div style={{
      width: size, height: size,
      position: "relative",
      flexShrink: 0,
      borderRadius: "50%",
      overflow: "hidden",
      background: "rgba(30, 30, 30, 0.6)",
    }}>
      {!ready && (
        <span style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "rgba(255,255,255,0.3)",
          fontSize: Math.round(size * 0.4),
          userSelect: "none",
          pointerEvents: "none",
        }}>
          ?
        </span>
      )}
      <canvas
        ref={canvasRef}
        width={size}
        height={size}
        style={{
          position: "absolute",
          inset: 0,
          width: size,
          height: size,
          display: "block",
          opacity: ready ? 1 : 0,
        }}
      />
    </div>
  );
}
