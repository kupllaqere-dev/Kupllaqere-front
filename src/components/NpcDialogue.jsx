import { forwardRef, useEffect, useState } from "react";
import styled, { keyframes, css } from "styled-components";
import { openNpcDialogue } from "../api/npcs";

const FONT = "Quicksand, Nunito, Poppins, sans-serif";
const GOLD = "#ffd65a";
const GOLD_DIM = "#c9a23f";
const PINK = "#f4a7c4";
const TEXT = "#f3f1f7";
const TEXT_DIM = "rgba(215, 212, 224, 0.7)";

/**
 * A conversation with an NPC, staged over the game: the world dims, the NPC
 * stands behind a chat box at the bottom of the screen, and one of their lines
 * (set in the admin NPC editor, picked at random by the server) types out.
 *
 * Keys: Space / Enter finishes the line, then leaves; 1 or Esc leaves.
 */

const dimIn = keyframes`
  from { opacity: 0; }
  to   { opacity: 1; }
`;

const portraitIn = keyframes`
  from { opacity: 0; transform: translateY(28px) scale(0.98); }
  to   { opacity: 1; transform: translateY(0) scale(1); }
`;

const boxIn = keyframes`
  from { opacity: 0; transform: translateY(24px); }
  to   { opacity: 1; transform: translateY(0); }
`;

const breathe = keyframes`
  0%, 100% { transform: translateY(0); }
  50%      { transform: translateY(-4px); }
`;

const blink = keyframes`
  0%, 100% { opacity: 0.25; transform: translateY(0); }
  50%      { opacity: 1;    transform: translateY(3px); }
`;

const Scene = styled.div`
  position: fixed;
  inset: 0;
  z-index: 9000;
  font-family: ${FONT};
  background:
    radial-gradient(ellipse 80% 60% at 50% 100%, rgba(255, 214, 90, 0.07), transparent 70%),
    radial-gradient(ellipse 120% 90% at 50% 50%, rgba(8, 7, 12, 0.35), rgba(8, 7, 12, 0.78));
  backdrop-filter: blur(3px) saturate(0.85);
  animation: ${dimIn} 0.22s ease-out;
`;

const Stage = styled.div`
  position: absolute;
  left: 50%;
  bottom: max(28px, 4vh);
  width: min(1040px, calc(100vw - 32px));
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
`;

// Zero-height row the portrait hangs from, so it always stands on the box's top edge.
const PortraitAnchor = styled.div`
  position: relative;
  height: 0;
  z-index: 1;
`;

const Halo = styled.div`
  position: absolute;
  left: clamp(0px, 6%, 64px);
  bottom: -40px;
  width: min(440px, 60vw);
  height: min(62vh, 620px);
  pointer-events: none;
  background: radial-gradient(ellipse 50% 46% at 50% 58%, rgba(255, 214, 90, 0.2), rgba(244, 167, 196, 0.08) 55%, transparent 75%);
  animation: ${dimIn} 0.5s ease-out both;
`;

const Portrait = styled.img`
  position: absolute;
  left: clamp(0px, 6%, 64px);
  /* Sinks into the box a little so the figure reads as standing behind it. */
  bottom: -56px;
  height: min(62vh, 620px);
  width: min(440px, 60vw);
  object-fit: contain;
  object-position: bottom center;
  pointer-events: none;
  user-select: none;
  filter: drop-shadow(0 0 1px rgba(255, 230, 170, 0.55)) drop-shadow(0 18px 40px rgba(0, 0, 0, 0.55));
  -webkit-mask-image: linear-gradient(to bottom, #000 78%, transparent 100%);
  mask-image: linear-gradient(to bottom, #000 78%, transparent 100%);
  animation: ${portraitIn} 0.45s cubic-bezier(0.2, 0.8, 0.2, 1) both, ${breathe} 4.5s ease-in-out 0.5s infinite;
`;

const Box = styled.div`
  position: relative;
  z-index: 2;
  min-height: 190px;
  padding: 34px 40px 22px;
  box-sizing: border-box;
  border-radius: 24px;
  background:
    radial-gradient(600px 200px at 0% 0%, rgba(255, 214, 90, 0.08), transparent 60%),
    radial-gradient(500px 200px at 100% 100%, rgba(244, 167, 196, 0.07), transparent 60%),
    rgba(22, 20, 28, 0.9);
  backdrop-filter: blur(14px);
  border: 1px solid rgba(255, 214, 90, 0.3);
  box-shadow: 0 30px 80px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.05);
  animation: ${boxIn} 0.3s cubic-bezier(0.2, 0.8, 0.2, 1) both;
  ${({ $waiting }) => $waiting && css`
    visibility: hidden;
    animation: none;
  `}

  /* Gold-to-pink hairline along the top edge. */
  &::before {
    content: "";
    position: absolute;
    left: 24px;
    right: 24px;
    top: -1px;
    height: 1px;
    background: linear-gradient(90deg, transparent, ${GOLD} 25%, ${PINK} 75%, transparent);
    opacity: 0.8;
  }
`;

const NamePlate = styled.div`
  position: absolute;
  top: -19px;
  left: 36px;
  display: flex;
  align-items: baseline;
  gap: 10px;
  padding: 8px 20px 9px;
  border-radius: 999px;
  background: linear-gradient(180deg, #2a2632, #1b1922);
  border: 1px solid rgba(255, 214, 90, 0.45);
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.4);
`;

const Name = styled.span`
  font-size: 17px;
  font-weight: 800;
  letter-spacing: 0.3px;
  color: ${GOLD};
`;

const Title = styled.span`
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.5px;
  color: ${GOLD_DIM};
`;

const Close = styled.button`
  position: absolute;
  top: 14px;
  right: 16px;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(255, 255, 255, 0.04);
  color: ${TEXT_DIM};
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
  &:hover { color: #fff; background: rgba(255, 255, 255, 0.1); }
`;

const Speech = styled.p`
  margin: 0;
  min-height: 3.2em;
  max-width: 880px;
  font-size: 18px;
  font-weight: 600;
  line-height: 1.65;
  color: ${TEXT};
  cursor: ${({ $typing }) => ($typing ? "pointer" : "default")};
`;

const More = styled.span`
  display: inline-block;
  margin-left: 8px;
  color: ${GOLD};
  animation: ${blink} 1.1s ease-in-out infinite;
`;

const Options = styled.div`
  margin-top: 16px;
  display: flex;
  flex-direction: column;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
`;

const Option = styled.button`
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px 12px;
  border: none;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
  border-radius: 10px;
  background: transparent;
  text-align: left;
  font-family: ${FONT};
  font-size: 15.5px;
  font-weight: 700;
  color: ${TEXT_DIM};
  cursor: pointer;
  transition: background 0.12s ease, color 0.12s ease, transform 0.12s ease;
  animation: ${boxIn} 0.25s ease-out both;
  animation-delay: ${({ $i }) => `${$i * 45}ms`};

  &:hover, &:focus-visible {
    outline: none;
    background: linear-gradient(90deg, rgba(255, 214, 90, 0.12), rgba(255, 214, 90, 0.01));
    color: #fff;
    transform: translateX(3px);
  }

`;

const Key = styled.span`
  width: 22px;
  height: 22px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  font-size: 11.5px;
  font-weight: 800;
  color: rgba(255, 255, 255, 0.55);
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
`;

const Mark = styled.span`
  width: 18px;
  flex-shrink: 0;
  text-align: center;
  color: ${PINK};
`;

const ErrorText = styled.div`
  margin-top: 12px;
  font-size: 13.5px;
  font-weight: 700;
  color: #f1a4a4;
`;

/** Reveals text a few characters at a time; finishing early shows it all. */
function useTypewriter(text) {
  const [state, setState] = useState({ text, shown: 0 });
  // A new line restarts the reveal; adjusted during render so the old text never flashes.
  if (state.text !== text) setState({ text, shown: 0 });

  useEffect(() => {
    if (!text) return undefined;
    const id = setInterval(() => {
      setState((s) => {
        if (s.text !== text || s.shown >= text.length) {
          clearInterval(id);
          return s;
        }
        return { ...s, shown: s.shown + 2 };
      });
    }, 18);
    return () => clearInterval(id);
  }, [text]);

  const length = text?.length ?? 0;
  const shown = state.text === text ? state.shown : 0;
  return [text ? text.slice(0, shown) : "", () => setState({ text, shown: length }), shown >= length];
}

const NpcDialogue = forwardRef(function NpcDialogue({ npcId, portrait, onClose }, ref) {
  const [dialogue, setDialogue] = useState(null);
  const [error, setError] = useState(null);
  // An NPC without lines of its own just looks at you.
  const text = dialogue ? dialogue.text || "…" : null;
  const [typed, finishTyping, typedAll] = useTypewriter(text);

  // Mounted per conversation (keyed in Game.jsx), so this runs once per click.
  useEffect(() => {
    let cancelled = false;
    openNpcDialogue(npcId)
      .then((d) => { if (!cancelled) setDialogue(d); })
      .catch((err) => { if (!cancelled) setError(err.message || "They don't want to talk right now."); });
    return () => { cancelled = true; };
  }, [npcId]);

  const showGoodbye = (dialogue && typedAll) || !!error;

  useEffect(() => {
    // Capture phase, so the conversation owns these keys before the chat box
    // (which grabs Enter) or anything else sees them.
    const onKey = (e) => {
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      const handled = () => { e.preventDefault(); e.stopPropagation(); };
      if (e.key === "Escape") { handled(); onClose?.(); return; }
      if (e.key === " " || e.key === "Enter") {
        handled();
        if (dialogue && !typedAll) finishTyping();
        else onClose?.();
        return;
      }
      if (e.key === "1" && showGoodbye) { handled(); onClose?.(); }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose, dialogue, typedAll, finishTyping, showGoodbye]);

  const name = dialogue?.npc?.name || "";

  return (
    <Scene
      ref={ref}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}
      onClick={(e) => e.stopPropagation()}
    >
      <Stage>
        <PortraitAnchor>
          <Halo />
          {portrait && <Portrait src={portrait} alt="" draggable={false} />}
        </PortraitAnchor>

        {/* Space is held from the start so the portrait never shifts; the box
            itself appears (sliding in) only once the line has arrived. */}
        <Box key={dialogue || error ? "ready" : "waiting"} $waiting={!dialogue && !error}>
          {name && (
            <NamePlate>
              <Name>{name}</Name>
              {dialogue?.npc?.title && <Title>{dialogue.npc.title}</Title>}
            </NamePlate>
          )}
          <Close onClick={onClose} aria-label="Leave conversation">×</Close>

          <Speech $typing={!typedAll} onClick={finishTyping}>
            {dialogue ? typed : ""}
            {dialogue && !typedAll && <More>▾</More>}
          </Speech>

          {showGoodbye && (
            <Options>
              <Option $i={0} onClick={onClose}>
                <Key>1</Key>
                <Mark>·</Mark>
                Goodbye.
              </Option>
            </Options>
          )}

          {error && <ErrorText>{error}</ErrorText>}
        </Box>
      </Stage>
    </Scene>
  );
});

export default NpcDialogue;
