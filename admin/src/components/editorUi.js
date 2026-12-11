import styled from "styled-components";

/**
 * Form primitives for the admin content editors (NPCs).
 * Neutral grey with a gold accent, matching the game's dialogue UI.
 */
export const GOLD = "#e6b94a";

export const Page = styled.div`
  display: flex;
  flex-direction: column;
  height: calc(100vh - 64px);
`;

export const Header = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
`;

export const PageTitle = styled.h2`
  font-size: 22px;
  font-weight: 700;
  color: #fff;
  margin: 0;
`;

export const Count = styled.span`
  font-size: 16px;
  font-weight: 400;
  color: #666;
`;

export const Split = styled.div`
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 20px;
`;

export const ListPane = styled.div`
  width: 300px;
  flex-shrink: 0;
  overflow-y: auto;
  border-right: 1px solid #ffffff10;
  padding-right: 12px;
`;

export const EditorPane = styled.div`
  flex: 1;
  min-width: 0;
  overflow-y: auto;
  padding-right: 8px;
`;

export const GroupLabel = styled.div`
  margin: 14px 0 4px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 1px;
  text-transform: uppercase;
  color: #666;
`;

export const ListItem = styled.button`
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border: none;
  border-radius: 8px;
  text-align: left;
  font-size: 13px;
  cursor: pointer;
  color: ${({ $active }) => ($active ? "#fff" : "#bbb")};
  background: ${({ $active }) => ($active ? "rgba(230, 185, 74, 0.12)" : "transparent")};
  box-shadow: ${({ $active }) => ($active ? `inset 2px 0 0 ${GOLD}` : "none")};
  opacity: ${({ $muted }) => ($muted ? 0.5 : 1)};

  &:hover { background: rgba(255, 255, 255, 0.05); }

  small { margin-left: auto; color: #666; font-size: 11px; }
`;

export const Section = styled.div`
  padding: 16px 0;
  & + & { border-top: 1px solid #ffffff10; }
`;

export const SectionTitle = styled.h4`
  margin: 0 0 12px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.8px;
  text-transform: uppercase;
  color: ${GOLD};
  display: flex;
  align-items: center;
  gap: 10px;
`;

export const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(${({ $cols }) => $cols || 3}, minmax(0, 1fr));
  gap: 10px 14px;
`;

export const Field = styled.label`
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 11px;
  font-weight: 600;
  color: #888;
  grid-column: ${({ $span }) => ($span ? `span ${$span}` : "auto")};
`;

const control = `
  padding: 7px 9px;
  border-radius: 7px;
  border: 1px solid #ffffff18;
  background: #15151a;
  color: #ddd;
  font-size: 13px;
  font-family: inherit;
  &:focus { outline: none; border-color: ${GOLD}; }
`;

export const Input = styled.input`${control}`;
export const Select = styled.select`${control}`;
export const TextArea = styled.textarea`
  ${control}
  min-height: ${({ $rows }) => ($rows || 3) * 20}px;
  resize: vertical;
  line-height: 1.5;
`;

export const Check = styled.label`
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
  color: #ccc;
  cursor: pointer;
`;

export const Row = styled.div`
  display: grid;
  grid-template-columns: ${({ $cols }) => $cols};
  gap: 8px;
  align-items: end;
  padding: 8px 0;
  & + & { border-top: 1px dashed #ffffff0c; }
`;

export const Btn = styled.button`
  padding: 6px 12px;
  border-radius: 7px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  border: 1px solid ${({ $danger, $primary }) => ($danger ? "rgba(255,80,80,0.4)" : $primary ? GOLD : "#ffffff18")};
  background: ${({ $danger, $primary }) => ($danger ? "rgba(255,80,80,0.12)" : $primary ? GOLD : "transparent")};
  color: ${({ $danger, $primary }) => ($danger ? "#ff8a8a" : $primary ? "#1c1406" : "#ccc")};
  &:disabled { opacity: 0.4; cursor: not-allowed; }
  &:hover:not(:disabled) { filter: brightness(1.1); }
`;

export const Actions = styled.div`
  display: flex;
  gap: 8px;
  align-items: center;
`;

export const ErrMsg = styled.pre`
  white-space: pre-wrap;
  font-family: inherit;
  color: #ff8a8a;
  font-size: 13px;
  margin: 0 0 12px;
  padding: 10px 12px;
  border-radius: 8px;
  background: rgba(255, 80, 80, 0.08);
`;

export const OkMsg = styled.div`
  color: #8fd6a4;
  font-size: 13px;
`;

export const Hint = styled.div`
  font-size: 12px;
  color: #666;
  line-height: 1.5;
`;

export const Empty = styled.div`
  padding: 40px;
  text-align: center;
  color: #555;
`;
