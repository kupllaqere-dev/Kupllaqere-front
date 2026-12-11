import { useRef, useState } from "react";
import styled from "styled-components";
import * as U from "./editorUi";

const ImageRow = styled.div`
  display: flex;
  gap: 16px;
  align-items: flex-start;
`;

const Preview = styled.div`
  width: ${({ $wide }) => ($wide ? 260 : 120)}px;
  height: ${({ $wide }) => ($wide ? 120 : 160)}px;
  flex-shrink: 0;
  border-radius: 10px;
  border: 1px dashed ${({ $over }) => ($over ? U.GOLD : "#ffffff22")};
  background:
    repeating-conic-gradient(#ffffff08 0% 25%, transparent 0% 50%) 0 0 / 16px 16px,
    #15151a;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  overflow: hidden;
  cursor: pointer;
  color: #666;
  font-size: 12px;
  text-align: center;

  img { max-width: 100%; max-height: 100%; object-fit: contain; }
  span { margin: auto; padding: 10px; }
`;

const SlotTitle = styled.div`
  font-size: 13px;
  font-weight: 700;
  color: #ddd;
  margin-bottom: 8px;
`;

const Pending = styled.span`
  font-size: 12px;
  color: ${U.GOLD};
`;

/**
 * One picture in a content editor: a drop zone with a preview, plus choose/remove.
 * `fallback` is shown faded when the slot is empty but something else stands in.
 */
export default function ImageSlot({ title, hint, url, fallback, fallbackNote, pending, flip, wide, busy, onChoose, onRemove, children }) {
  const fileRef = useRef(null);
  const [over, setOver] = useState(false);
  const shown = url || fallback;
  return (
    <div>
      <SlotTitle>{title}</SlotTitle>
      <ImageRow>
        <Preview
          $over={over}
          $wide={wide}
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); onChoose(e.dataTransfer.files?.[0]); }}
          title="Click or drop a PNG / WebP"
        >
          {shown ? (
            <img src={shown} alt="" style={{ transform: flip ? "scaleX(-1)" : "none", opacity: url ? 1 : 0.35 }} />
          ) : (
            <span>Drop a PNG or WebP here, or click to choose</span>
          )}
        </Preview>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/webp"
          style={{ display: "none" }}
          onChange={(e) => { onChoose(e.target.files?.[0]); e.target.value = ""; }}
        />
        <div style={{ flex: 1, minWidth: 0 }}>
          {children}
          <U.Actions style={{ marginTop: 10, flexWrap: "wrap" }}>
            <U.Btn onClick={() => fileRef.current?.click()}>{url ? "Replace" : "Choose image"}</U.Btn>
            {url && <U.Btn $danger disabled={busy} onClick={onRemove}>Remove</U.Btn>}
            {pending && <Pending>Uploads when you save</Pending>}
          </U.Actions>
          {!url && fallbackNote && <U.Hint style={{ marginTop: 8 }}>{fallbackNote}</U.Hint>}
          <U.Hint style={{ marginTop: 8 }}>{hint}</U.Hint>
        </div>
      </ImageRow>
    </div>
  );
}
