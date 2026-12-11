import styled, { css } from "styled-components";

/**
 * Look of the admin Quests page: roomy, colour-coded, big targets.
 * Gold is the main action colour; each category and each part of the form
 * has its own accent so it's easy to find your way around.
 */

export const FONT = "Quicksand, Nunito, Poppins, system-ui, sans-serif";
export const GOLD = "#e6b94a";
export const GREEN = "#5ec48a";
export const BLUE = "#4fb3e8";
export const ORANGE = "#f0a04b";
export const ROSE = "#f06b8f";
export const TEAL = "#43c6b4";
export const RED = "#ff7b7b";

export const CATEGORY_COLOR = { tutorial: GREEN, daily: BLUE, weekly: ORANGE, event: ROSE };

const tint = (hex, alpha) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
};
export { tint };

// ── Page frame ──────────────────────────────────────────────

export const Page = styled.div`
  display: flex;
  flex-direction: column;
  height: calc(100vh - 64px);
  font-family: ${FONT};
`;

export const PageHead = styled.div`
  display: flex;
  align-items: baseline;
  gap: 12px;
  margin-bottom: 18px;
  h2 { margin: 0; font-size: 26px; font-weight: 800; color: #fff; }
  span { font-size: 15px; color: #777; font-weight: 600; }
`;

export const Split = styled.div`
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 24px;
`;

export const Rail = styled.nav`
  width: 220px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

export const RailItem = styled.button`
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 13px 16px;
  border-radius: 12px;
  border: 1px solid ${({ $active }) => ($active ? tint(GOLD, 0.5) : "#ffffff12")};
  background: ${({ $active }) => ($active ? tint(GOLD, 0.12) : "#1f1f26")};
  color: ${({ $active }) => ($active ? "#fff" : "#bbb")};
  font-family: ${FONT};
  font-size: 15px;
  font-weight: 700;
  text-align: left;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s, color 0.15s;
  &:hover { color: #fff; border-color: ${tint(GOLD, 0.4)}; }
  b {
    margin-left: auto;
    min-width: 26px;
    padding: 2px 8px;
    border-radius: 999px;
    background: ${tint(GOLD, 0.18)};
    color: ${GOLD};
    font-size: 12px;
    text-align: center;
  }
`;

export const RailCounts = styled.div`
  margin-top: 10px;
  padding: 12px 4px 0;
  border-top: 1px solid #ffffff10;
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 13px;
  color: #999;
  div { display: flex; align-items: center; gap: 8px; }
  b { margin-left: auto; color: #ddd; }
`;

export const Dot = styled.i`
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
  background: ${({ $color }) => $color};
  box-shadow: 0 0 0 3px ${({ $color }) => tint($color, 0.18)};
`;

export const Main = styled.div`
  flex: 1;
  min-width: 0;
  overflow-y: auto;
  padding-right: 10px;
  display: flex;
  flex-direction: column;
`;

// ── Buttons ─────────────────────────────────────────────────

const VARIANTS = {
  primary: css`
    background: ${GOLD};
    border-color: ${GOLD};
    color: #1c1406;
    &:hover:not(:disabled) { background: #f2c85c; }
  `,
  secondary: css`
    background: #262630;
    border-color: #ffffff1c;
    color: #e4e4e4;
    &:hover:not(:disabled) { border-color: ${tint(GOLD, 0.6)}; color: #fff; }
  `,
  danger: css`
    background: ${tint(RED, 0.1)};
    border-color: ${tint(RED, 0.45)};
    color: ${RED};
    &:hover:not(:disabled) { background: ${tint(RED, 0.2)}; }
  `,
  ghost: css`
    background: transparent;
    border-color: transparent;
    color: #999;
    &:hover:not(:disabled) { color: #fff; background: #ffffff0a; }
  `,
};

export const Button = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: ${({ $small }) => ($small ? "7px 12px" : "11px 20px")};
  border-radius: 10px;
  border: 1px solid transparent;
  font-family: ${FONT};
  font-size: ${({ $small }) => ($small ? "13px" : "14.5px")};
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s, color 0.15s, transform 0.1s;
  ${({ $variant }) => VARIANTS[$variant || "secondary"]}
  &:active:not(:disabled) { transform: translateY(1px); }
  &:disabled { opacity: 0.4; cursor: not-allowed; }
`;

/** A wide dashed "add something" button. */
export const AddButton = styled.button`
  width: 100%;
  padding: 14px;
  margin-top: 12px;
  border-radius: 12px;
  border: 2px dashed ${({ $color }) => tint($color || GOLD, 0.4)};
  background: ${({ $color }) => tint($color || GOLD, 0.05)};
  color: ${({ $color }) => $color || GOLD};
  font-family: ${FONT};
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s;
  &:hover:not(:disabled) { background: ${({ $color }) => tint($color || GOLD, 0.12)}; border-color: ${({ $color }) => $color || GOLD}; }
  &:disabled { opacity: 0.4; cursor: not-allowed; }
`;

// ── Form ────────────────────────────────────────────────────

export const Panel = styled.section`
  margin-bottom: 18px;
  padding: 20px 22px 22px;
  border-radius: 16px;
  background: #1f1f26;
  border: 1px solid #ffffff0d;
  border-top: 3px solid ${({ $color }) => $color};
`;

export const PanelHead = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  h3 { margin: 0; font-size: 18px; font-weight: 800; color: #fff; }
  p { margin: 2px 0 0; font-size: 13px; color: #8a8a96; }
  > :last-child:not(div) { margin-left: auto; }
`;

export const PanelIcon = styled.span`
  width: 38px;
  height: 38px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 11px;
  font-size: 19px;
  background: ${({ $color }) => tint($color, 0.16)};
  border: 1px solid ${({ $color }) => tint($color, 0.4)};
`;

export const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(${({ $cols }) => $cols || 2}, minmax(0, 1fr));
  gap: 14px 16px;
`;

export const Columns = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 22px;
  @media (max-width: 1150px) { grid-template-columns: 1fr; }
`;

export const Field = styled.label`
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
  grid-column: ${({ $span }) => ($span ? `span ${$span}` : "auto")};
  > span {
    font-size: 13px;
    font-weight: 700;
    color: ${({ $color }) => $color || "#b4b4c0"};
  }
  > small { font-size: 12px; color: #777; margin-top: -2px; }
`;

const control = css`
  width: 100%;
  box-sizing: border-box;
  padding: 11px 13px;
  border-radius: 10px;
  border: 1px solid #ffffff1a;
  background: #15151b;
  color: #eee;
  font-family: ${FONT};
  font-size: 14.5px;
  font-weight: 500;
  transition: border-color 0.15s, box-shadow 0.15s;
  &:focus {
    outline: none;
    border-color: ${({ $color }) => $color || GOLD};
    box-shadow: 0 0 0 3px ${({ $color }) => tint($color || GOLD, 0.18)};
  }
  &:disabled { opacity: 0.55; cursor: not-allowed; }
`;

export const Input = styled.input`${control}`;
export const Select = styled.select`${control} cursor: pointer;`;
export const TextArea = styled.textarea`
  ${control}
  min-height: ${({ $rows }) => ($rows || 3) * 24}px;
  resize: vertical;
  line-height: 1.55;
`;

/** On/off switch with a label. */
export const Toggle = styled.label`
  display: inline-flex;
  align-items: center;
  gap: 12px;
  cursor: pointer;
  user-select: none;
  font-size: 14.5px;
  font-weight: 700;
  color: ${({ $on }) => ($on ? GREEN : "#999")};
  input { display: none; }
  i {
    position: relative;
    width: 46px;
    height: 26px;
    border-radius: 999px;
    background: ${({ $on }) => ($on ? tint(GREEN, 0.35) : "#2c2c36")};
    border: 1px solid ${({ $on }) => ($on ? GREEN : "#ffffff20")};
    transition: background 0.2s, border-color 0.2s;
    &::after {
      content: "";
      position: absolute;
      top: 3px;
      left: ${({ $on }) => ($on ? "23px" : "3px")};
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: ${({ $on }) => ($on ? GREEN : "#888")};
      transition: left 0.2s, background 0.2s;
    }
  }
`;

export const Note = styled.div`
  display: flex;
  gap: 10px;
  align-items: flex-start;
  padding: 12px 14px;
  border-radius: 10px;
  font-size: 13.5px;
  line-height: 1.5;
  color: #c8c8d2;
  background: ${({ $color }) => tint($color || BLUE, 0.08)};
  border: 1px solid ${({ $color }) => tint($color || BLUE, 0.25)};
`;

export const ErrorBox = styled.pre`
  white-space: pre-wrap;
  font-family: ${FONT};
  font-size: 14px;
  font-weight: 600;
  color: ${RED};
  margin: 0 0 16px;
  padding: 14px 16px;
  border-radius: 12px;
  background: ${tint(RED, 0.08)};
  border: 1px solid ${tint(RED, 0.3)};
`;

// ── Editor header + category picker ─────────────────────────

export const BackLink = styled.button`
  align-self: flex-start;
  margin-bottom: 12px;
  padding: 6px 0;
  border: none;
  background: none;
  color: #999;
  font-family: ${FONT};
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  &:hover { color: #fff; }
`;

export const EditorTitle = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  h3 { margin: 0; font-size: 24px; font-weight: 800; color: #fff; }
`;

export const Badge = styled.span`
  padding: 4px 11px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.3px;
  color: ${({ $color }) => $color};
  background: ${({ $color }) => tint($color, 0.14)};
  border: 1px solid ${({ $color }) => tint($color, 0.4)};
`;

export const CategoryPicker = styled.div`
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 18px;
`;

export const CategoryButton = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 14px 12px;
  border-radius: 14px;
  font-family: ${FONT};
  font-size: 15.5px;
  font-weight: 800;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s, color 0.15s;
  border: 2px solid ${({ $active, $color }) => ($active ? $color : "#ffffff10")};
  background: ${({ $active, $color }) => ($active ? tint($color, 0.16) : "#1f1f26")};
  color: ${({ $active, $color }) => ($active ? $color : "#999")};
  &:hover { border-color: ${({ $color }) => $color}; color: ${({ $color }) => $color}; }
  span { font-size: 20px; }
`;

// ── Start & finish ──────────────────────────────────────────

export const Side = styled.div`
  padding: 16px 18px;
  border-radius: 14px;
  background: #19191f;
  border: 1px solid ${({ $color }) => tint($color, 0.3)};
  display: flex;
  flex-direction: column;
  gap: 14px;
`;

export const SideHead = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 15.5px;
  font-weight: 800;
  color: ${({ $color }) => $color};
`;

/** The two pictures of one conversation, side by side when there's room. */
export const Pictures = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 16px;
  padding: 14px 16px;
  border-radius: 12px;
  background: #15151b;
  border: 1px dashed #ffffff18;
`;

export const Answers = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
`;

// ── Requirements ────────────────────────────────────────────

export const Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
`;

export const Chip = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 8px 7px 14px;
  border-radius: 999px;
  border: 1px solid ${({ $color }) => tint($color, 0.45)};
  background: ${({ $color }) => tint($color, 0.12)};
  color: #eee;
  font-size: 13.5px;
  font-weight: 700;
  small { color: ${({ $color }) => $color}; font-weight: 700; }
  button {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    border: none;
    background: #00000040;
    color: #ccc;
    cursor: pointer;
    font-size: 12px;
    &:hover { background: ${tint(RED, 0.3)}; color: #fff; }
  }
`;

// ── Objectives ──────────────────────────────────────────────

export const Objective = styled.div`
  padding: 18px 0;
  & + & { border-top: 1px solid #ffffff12; }
  &:first-of-type { padding-top: 4px; }
`;

export const ObjectiveHead = styled.div`
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 14px;
  h4 { margin: 0; font-size: 16px; font-weight: 800; color: #fff; }
`;

export const Num = styled.span`
  width: ${({ $small }) => ($small ? 26 : 32)}px;
  height: ${({ $small }) => ($small ? 26 : 32)}px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  font-size: ${({ $small }) => ($small ? 13 : 15)}px;
  font-weight: 800;
  color: ${({ $color }) => $color};
  background: ${({ $color }) => tint($color, 0.15)};
  border: 2px solid ${({ $color }) => tint($color, 0.55)};
`;

export const KindSwitch = styled.div`
  display: inline-flex;
  padding: 3px;
  gap: 3px;
  border-radius: 11px;
  background: #15151b;
  border: 1px solid #ffffff14;
  button {
    padding: 7px 16px;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: #888;
    font-family: ${FONT};
    font-size: 13.5px;
    font-weight: 800;
    cursor: pointer;
    transition: background 0.15s, color 0.15s;
    &:hover { color: #ddd; }
    &[aria-pressed="true"] { background: ${tint(BLUE, 0.2)}; color: ${BLUE}; }
    &[aria-pressed="true"][data-kind="chain"] { background: ${tint(TEAL, 0.2)}; color: ${TEAL}; }
  }
`;

/** A chain's steps hang off a coloured line, like a timeline. */
export const Steps = styled.div`
  margin: 14px 0 0 15px;
  padding-left: 26px;
  border-left: 2px solid ${tint(TEAL, 0.45)};
`;

export const Step = styled.div`
  position: relative;
  padding: 14px 16px 16px;
  margin-bottom: 12px;
  border-radius: 12px;
  background: #19191f;
  border: 1px solid ${tint(TEAL, 0.22)};
  &::before {
    content: "";
    position: absolute;
    left: -28px;
    top: 26px;
    width: 26px;
    height: 2px;
    background: ${tint(TEAL, 0.45)};
  }
`;

// ── Footer ──────────────────────────────────────────────────

export const Footer = styled.div`
  position: sticky;
  bottom: 0;
  margin-top: auto;
  padding: 16px 0 18px;
  display: flex;
  align-items: center;
  gap: 12px;
  background: linear-gradient(to top, #18181d 75%, transparent);
`;

export const Status = styled.span`
  font-size: 14px;
  font-weight: 700;
  color: ${({ $color }) => $color};
`;

// ── Quest list ──────────────────────────────────────────────

export const Group = styled.div`
  margin-bottom: 26px;
`;

export const GroupHead = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
  padding-bottom: 10px;
  border-bottom: 2px solid ${({ $color }) => tint($color, 0.35)};
  h3 { margin: 0; font-size: 17px; font-weight: 800; color: ${({ $color }) => $color}; }
  span { font-size: 13px; color: #777; font-weight: 700; }
`;

export const QuestRow = styled.button`
  width: 100%;
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 14px 14px 14px 16px;
  border: none;
  border-bottom: 1px solid #ffffff0c;
  border-left: 4px solid ${({ $color }) => $color};
  background: transparent;
  text-align: left;
  font-family: ${FONT};
  cursor: pointer;
  transition: background 0.15s;
  opacity: ${({ $muted }) => ($muted ? 0.62 : 1)};
  &:hover { background: ${({ $color }) => tint($color, 0.07)}; opacity: 1; }
  > div { flex: 1; min-width: 0; }
  strong { display: block; color: #f2f2f2; font-size: 15.5px; font-weight: 800; margin-bottom: 6px; }
`;

export const Meta = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  font-size: 13px;
  font-weight: 600;
  color: #9a9aa6;
  span { display: inline-flex; align-items: center; gap: 5px; }
`;

export const Empty = styled.div`
  margin: 60px auto;
  text-align: center;
  color: #888;
  font-size: 15px;
  p { margin: 0 0 16px; }
`;
