import { useEffect, useState } from "react";
import styled, { css } from "styled-components";

/**
 * The Mine's control panel: start/stop AFK mining, what this session has
 * earned, and the player's Mining Fatigue.
 *
 * FRONT END ONLY — the server runs the session and owns every number shown
 * here (fv-game-back/lib/mining.js). `state` is its latest `mine:state`
 * push, stamped with `receivedAt`; the countdowns tick down locally from
 * there until the next push corrects them.
 */

const Panel = styled.div`
  position: absolute;
  left: 50%;
  bottom: 22px;
  transform: translateX(-50%);
  z-index: 300;
  width: 380px;
  padding: 16px 18px;
  box-sizing: border-box;
  border-radius: 14px;
  background: rgba(34, 32, 30, 0.94);
  border: 1px solid rgba(216, 178, 106, 0.45);
  box-shadow: 0 14px 34px rgba(0, 0, 0, 0.5);
  font-family: Quicksand, Nunito, Poppins, sans-serif;
  color: rgba(225, 218, 205, 0.85);
`;

const Head = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
`;

const Title = styled.div`
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0.3px;
  color: #f4dcae;
`;

const Status = styled.span`
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.6px;
  text-transform: uppercase;
  color: ${({ $on }) => ($on ? "#9fd58a" : "rgba(225, 218, 205, 0.5)")};
`;

const Note = styled.div`
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.4;
  color: rgba(225, 218, 205, 0.75);
`;

const Divider = styled.div`
  height: 1px;
  margin: 12px 0;
  background: rgba(216, 178, 106, 0.22);
`;

const Row = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 13px;

  & + & {
    margin-top: 6px;
  }

  b {
    color: #f4dcae;
    font-variant-numeric: tabular-nums;
  }
`;

const Nectar = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-weight: 700;
  color: #ffd66b;
  font-variant-numeric: tabular-nums;

  img {
    width: 16px;
    height: 16px;
  }
`;

const Label = styled.div`
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.6px;
  text-transform: uppercase;
  color: ${({ $warn }) => ($warn ? "#e8a36a" : "rgba(225, 218, 205, 0.6)")};
`;

const Pips = styled.div`
  display: flex;
  gap: 4px;
  margin: 8px 0 6px;
`;

const Pip = styled.span`
  flex: 1;
  height: 7px;
  border-radius: 999px;
  background: ${({ $on }) => ($on ? "#d9824a" : "rgba(255, 255, 255, 0.08)")};
`;

const Actions = styled.div`
  display: flex;
  gap: 8px;
  margin-top: 14px;
`;

const Btn = styled.button`
  flex: 1;
  padding: 10px 12px;
  border-radius: 9px;
  font-family: inherit;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.6px;
  cursor: pointer;
  transition: background 0.15s, opacity 0.15s;

  ${({ $primary }) =>
    $primary
      ? css`
          border: 1px solid rgba(255, 214, 107, 0.7);
          background: linear-gradient(180deg, #d8a64a 0%, #a8752a 100%);
          color: #2a1a08;
          &:hover:not(:disabled) { background: linear-gradient(180deg, #e6b65a 0%, #b88233 100%); }
        `
      : css`
          border: 1px solid rgba(216, 178, 106, 0.4);
          background: rgba(255, 255, 255, 0.05);
          color: #f4dcae;
          &:hover:not(:disabled) { background: rgba(255, 255, 255, 0.1); }
        `}

  &:disabled {
    opacity: 0.45;
    cursor: default;
  }
`;

const Message = styled.div`
  margin-top: 10px;
  font-size: 12px;
  color: ${({ $error }) => ($error ? "#ff9b8a" : "#9fd58a")};
`;

/** "1:05:09" / "4:32" / "0:07" */
function clock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/** Pips drawn for the fatigue bar — enough for a full 100% penalty. */
const PIP_COUNT = 10;

export default function MinePanel({ state, tonic, onStart, onStop, onUseTonic }) {
  // Re-render once a second so the countdowns move between server pushes.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  if (!state) {
    return (
      <Panel>
        <Head><Title>⛏ The Mine</Title></Head>
        <Note>Checking your mining fatigue…</Note>
      </Panel>
    );
  }

  const elapsed = now - (state.receivedAt ?? now);
  const mining = state.mining;
  const stacks = state.stacks ?? 0;
  const left = (ms) => Math.max(0, (ms ?? 0) - elapsed);

  const nextWearOff = stacks > 0 ? left(state.stackExpiresInMs?.[0]) : 0;
  // The shift clock only runs while mining; standing idle it holds still.
  const nextStackIn = mining ? left(state.nextStackInMs) : state.nextStackInMs;
  const fatigueStarted = (state.shiftMs ?? 0) >= (state.fatigueOnsetMs ?? Infinity) || stacks > 0;

  const tonicName = tonic?.name ?? "Miner's Tonic";
  const tonicCount = tonic?.count ?? 0;

  const drinkTonic = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await onUseTonic?.();
      setMessage({ text: "Your fatigue is gone — back to full strength." });
    } catch (err) {
      setMessage({ text: err.message || "That didn't work", error: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel>
      <Head>
        <Title>⛏ The Mine</Title>
        <Status $on={mining}>{mining ? "Mining" : "Idle"}</Status>
      </Head>

      {mining ? (
        <>
          <Divider />
          <Row>
            <span>Earned this session</span>
            <Nectar>
              <img src="/icons/Nectar.png" alt="" />
              {(state.sessionEarned ?? 0).toLocaleString()}
            </Nectar>
          </Row>
          <Row>
            <span>Next payout in <b>{clock(left(state.nextPayoutInMs))}</b></span>
            <Nectar>+{state.nextPayout}</Nectar>
          </Row>
        </>
      ) : (
        <Note>
          Mine for nectar while you rest — you'll earn {state.basePayout} nectar every
          minute for as long as you stay in the Mine. No need to stay at the keyboard.
        </Note>
      )}

      <Divider />

      <Row>
        <Label $warn={stacks > 0}>Mining Fatigue{stacks > 0 ? ` ×${stacks}` : ""}</Label>
        <span>Yield <b>{state.yieldPct}%</b></span>
      </Row>
      <Pips>
        {Array.from({ length: PIP_COUNT }, (_, i) => <Pip key={i} $on={i < stacks} />)}
      </Pips>
      {stacks > 0 && (
        <Row>
          <span>Next stack wears off in</span>
          <b>{clock(nextWearOff)}</b>
        </Row>
      )}
      <Row>
        {fatigueStarted ? (
          <>
            <span>{mining ? "Next stack in" : "Next stack after"}</span>
            <b>{clock(nextStackIn)}</b>
          </>
        ) : (
          <>
            <span>Fatigue sets in after</span>
            <b>{clock(nextStackIn)}{mining ? "" : " of mining"}</b>
          </>
        )}
      </Row>
      <Note>
        Each stack takes {state.penaltyPct}% off your nectar and wears off after 30 minutes.
      </Note>

      <Actions>
        {mining ? (
          <Btn onClick={onStop}>STOP</Btn>
        ) : (
          <Btn $primary onClick={onStart}>START MINING</Btn>
        )}
        <Btn
          onClick={drinkTonic}
          disabled={busy || tonicCount === 0 || stacks === 0}
          title={
            tonicCount === 0
              ? `Buy a ${tonicName} in the shop`
              : stacks === 0
                ? "No fatigue to clear"
                : `Clear all fatigue (${tonicCount} left)`
          }
        >
          {tonic?.icon ?? "⚗️"} {busy ? "DRINKING…" : `TONIC ×${tonicCount}`}
        </Btn>
      </Actions>
      {message && <Message $error={message.error}>{message.text}</Message>}
    </Panel>
  );
}
