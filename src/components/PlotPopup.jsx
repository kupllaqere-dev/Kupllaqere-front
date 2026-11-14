import { forwardRef, useCallback, useEffect, useRef, useState } from "react";
import styled from "styled-components";
import PlayerThumbnail from "./PlayerThumbnail";
import { getSeed, formatRemaining, BUFF_BADGES } from "../game/PlanterSystem";

const Popup = styled.div`
  position: fixed;
  z-index: 1200;
  width: 252px;
  padding: 14px;
  box-sizing: border-box;
  border-radius: 14px;
  background: rgba(34, 32, 30, 0.96);
  border: 1px solid rgba(216, 178, 106, 0.45);
  box-shadow: 0 14px 34px rgba(0, 0, 0, 0.5);
  font-family: Quicksand, Nunito, Poppins, sans-serif;
  transform: translate(-50%, -112%);
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
`;

const Title = styled.div`
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.3px;
  color: #f4dcae;
`;

const Sub = styled.div`
  margin-top: 2px;
  font-size: 12px;
  color: rgba(225, 218, 205, 0.75);
`;

const Divider = styled.div`
  height: 1px;
  margin: 12px 0;
  background: rgba(216, 178, 106, 0.22);
`;

const Line = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  color: rgba(225, 218, 205, 0.85);

  & + & {
    margin-top: 6px;
  }

  strong {
    color: #f4dcae;
  }
`;

const Buffs = styled.div`
  display: flex;
  gap: 6px;
  margin-top: 10px;
`;

const Buff = styled.span`
  padding: 3px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  color: ${({ $color }) => $color};
  border: 1px solid ${({ $color }) => $color}66;
  background: ${({ $color }) => $color}1a;
`;

const Note = styled.div`
  margin-top: 12px;
  font-size: 12px;
  color: rgba(225, 218, 205, 0.7);
`;

const Row = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 14px;
`;

const Button = styled.button`
  padding: 7px 14px;
  border-radius: 9px;
  border: none;
  font-family: inherit;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: background 0.12s ease, color 0.12s ease;

  background: ${({ $danger }) => ($danger ? "#c4553f" : "transparent")};
  color: ${({ $danger }) => ($danger ? "#fff3ee" : "rgba(225, 218, 205, 0.85)")};

  &:hover:not(:disabled) {
    background: ${({ $danger }) => ($danger ? "#d96a52" : "rgba(255, 255, 255, 0.08)")};
    color: #fff;
  }

  &:disabled {
    opacity: 0.45;
    cursor: default;
  }
`;

/**
 * What a plant on the shared Farm is, whose it is and when it ripens — opened
 * by clicking an occupied plot the player can't harvest right now. On somebody
 * else's unprotected plant it offers to destroy it. `info` is a plot as
 * PlanterSystem.plotInfo() describes it; `timeOffset` is the server's clock
 * minus this machine's, so the countdown agrees with the marker on the bed.
 * Rendered into document.body, so `x`/`y` are viewport coordinates.
 */
const PlotPopup = forwardRef(function PlotPopup(
  { x, y, info, timeOffset = 0, onDestroy, onClose },
  ref,
) {
  const innerRef = useRef(null);
  const [clock, setClock] = useState(() => Date.now() + timeOffset);
  const seed = getSeed(info.seedId);
  const left = info.readyAt - clock;

  const setRefs = useCallback(
    (node) => {
      innerRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );

  // Phaser listens for mousedown/pointerdown on `window` too (see PlantPicker),
  // so keep clicks in here from reaching whatever sits behind the popup.
  useEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    const swallow = (e) => e.stopPropagation();
    el.addEventListener("mousedown", swallow);
    el.addEventListener("pointerdown", swallow);
    el.addEventListener("touchstart", swallow);
    return () => {
      el.removeEventListener("mousedown", swallow);
      el.removeEventListener("pointerdown", swallow);
      el.removeEventListener("touchstart", swallow);
    };
  }, []);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Keep the countdown ticking while the popup is open.
  useEffect(() => {
    const id = setInterval(() => setClock(Date.now() + timeOffset), 250);
    return () => clearInterval(id);
  }, [timeOffset]);

  return (
    <Popup ref={setRefs} onContextMenu={(e) => e.preventDefault()} style={{ left: x, top: y }}>
      <Header>
        <PlayerThumbnail playerName={info.ownerName} size={38} />
        <div>
          <Title>
            {seed.icon} {info.mine ? `Your ${seed.name}` : seed.name}
          </Title>
          <Sub>{info.mine ? "You planted this" : `Planted by ${info.ownerName}`}</Sub>
        </div>
      </Header>
      <Divider />
      <Line>
        {left > 0 ? "Ripens in" : "Status"}
        <strong>{left > 0 ? formatRemaining(left) : "Ripe"}</strong>
      </Line>
      {(info.fertilized || info.shielded) && (
        <Buffs>
          {info.fertilized && <Buff $color="#ffd34d">{BUFF_BADGES.fertilized} Fertilized</Buff>}
          {info.shielded && <Buff $color="#7fc8ff">{BUFF_BADGES.shielded} Protected</Buff>}
        </Buffs>
      )}
      {info.mine ? (
        <Note>Come back when it's ripe to harvest it.</Note>
      ) : info.shielded ? (
        <Note>A Protection Potion keeps this plant safe — it can't be destroyed.</Note>
      ) : (
        <Note>This plant isn't protected. You can pull it up.</Note>
      )}
      <Row>
        <Button onClick={onClose}>{info.mine || info.shielded ? "Close" : "Leave it"}</Button>
        {!info.mine && !info.shielded && (
          <Button
            $danger
            onClick={() => {
              onDestroy(info.plotIndex);
              onClose();
            }}
          >
            Destroy
          </Button>
        )}
      </Row>
    </Popup>
  );
});

export default PlotPopup;
