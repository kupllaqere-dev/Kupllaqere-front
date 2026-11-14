import { forwardRef, useCallback, useEffect, useRef, useState } from "react";
import styled from "styled-components";
import { fetchConsumables, purchaseConsumable } from "../api/consumables";
import { VENDOR } from "../game/FarmVendor";

const Popup = styled.div`
  position: fixed;
  z-index: 1200;
  width: 300px;
  padding: 14px;
  box-sizing: border-box;
  border-radius: 14px;
  background: rgba(34, 32, 30, 0.96);
  border: 1px solid rgba(216, 178, 106, 0.45);
  box-shadow: 0 14px 34px rgba(0, 0, 0, 0.5);
  font-family: Quicksand, Nunito, Poppins, sans-serif;
  transform: translate(-50%, -108%);
`;

const Title = styled.div`
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.3px;
  color: #f4dcae;

  span {
    margin-left: 6px;
    font-weight: 600;
    color: rgba(225, 218, 205, 0.6);
  }
`;

const Note = styled.div`
  margin-top: 4px;
  font-size: 12px;
  font-style: italic;
  color: rgba(225, 218, 205, 0.75);
`;

const Divider = styled.div`
  height: 1px;
  margin: 12px 0;
  background: rgba(216, 178, 106, 0.22);
`;

const Item = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;

  & + & {
    margin-top: 12px;
    padding-top: 12px;
    border-top: 1px solid rgba(255, 255, 255, 0.06);
  }
`;

const Icon = styled.span`
  font-size: 26px;
  line-height: 1;
`;

const Info = styled.div`
  flex: 1;
  min-width: 0;
`;

const Name = styled.div`
  font-size: 13px;
  font-weight: 700;
  color: #f4dcae;
`;

const Desc = styled.div`
  margin-top: 2px;
  font-size: 11px;
  line-height: 1.35;
  color: rgba(225, 218, 205, 0.75);
`;

const Owned = styled.div`
  margin-top: 3px;
  font-size: 11px;
  font-weight: 700;
  color: rgba(225, 218, 205, 0.55);
`;

const Amount = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  font-weight: 700;
  color: ${({ $short }) => ($short ? "#ff8f7a" : "#f4dcae")};
`;

const LisIcon = styled.img`
  width: 16px;
  height: 16px;
  object-fit: contain;
`;

const Button = styled.button`
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  min-width: 64px;
  padding: 6px 10px;
  border-radius: 9px;
  border: none;
  font-family: inherit;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  background: #c99a45;
  color: #231d14;
  transition: background 0.12s ease;

  ${Amount} {
    color: #231d14;
  }

  &:hover:not(:disabled) {
    background: #ddb15c;
  }

  &:disabled {
    opacity: 0.45;
    cursor: default;
  }
`;

const Footer = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: rgba(225, 218, 205, 0.75);
`;

const Empty = styled.div`
  font-size: 12px;
  color: rgba(225, 218, 205, 0.7);
`;

const Message = styled.div`
  margin-top: 10px;
  font-size: 12px;
  font-weight: 600;
  color: ${({ $error }) => ($error ? "#ff8f7a" : "#b9e3a6")};
`;

/**
 * The Farm gardener's stall: whatever the server's catalogue lists under
 * `vendor: "farm"` (Fertilizer and Protection Potions), bought one at a time
 * with Lis. What's bought lands in the Collectibles bag and is mixed into a
 * plot from the seed picker. Rendered into document.body, so `x`/`y` are
 * viewport coordinates.
 *
 * The stock is fetched fresh each time she's opened rather than trusted from
 * the copy loaded at login, which may predate items the server has since
 * added. `onOwnedChange` hands the fresh bag counts back up.
 */
const FarmVendorShop = forwardRef(function FarmVendorShop(
  { x, y, catalogue: initialCatalogue = [], owned = {}, balance = 0, onOwnedChange, onPurchased, onClose },
  ref,
) {
  const innerRef = useRef(null);
  const [catalogue, setCatalogue] = useState(initialCatalogue);
  const [loading, setLoading] = useState(true);
  const [buyingId, setBuyingId] = useState(null);
  const [message, setMessage] = useState(null); // { text, error }

  const items = catalogue.filter((item) => item.vendor === "farm");

  useEffect(() => {
    let cancelled = false;
    fetchConsumables()
      .then((data) => {
        if (cancelled) return;
        setCatalogue(data.catalogue || []);
        onOwnedChange?.(data.owned || {});
      })
      .catch((err) => {
        if (!cancelled) setMessage({ text: err.message, error: true });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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

  const buy = async (item) => {
    setBuyingId(item.id);
    setMessage(null);
    try {
      const data = await purchaseConsumable(item.id);
      onPurchased?.(data);
      setMessage({ text: `${item.name} added to your bag.`, error: false });
    } catch (err) {
      setMessage({ text: err.message, error: true });
    } finally {
      setBuyingId(null);
    }
  };

  return (
    <Popup ref={setRefs} onContextMenu={(e) => e.preventDefault()} style={{ left: x, top: y }}>
      <Title>
        {VENDOR.name}
        <span>{VENDOR.title}</span>
      </Title>
      <Note>"Something to help your plants along, dear?"</Note>
      <Divider />
      {items.length === 0 && (
        <Empty>{loading ? "Fetching her stock..." : "She has nothing for sale right now."}</Empty>
      )}
      {items.map((item) => {
        const short = balance < item.cost;
        return (
          <Item key={item.id}>
            <Icon>{item.icon}</Icon>
            <Info>
              <Name>{item.name}</Name>
              <Desc>{item.description}</Desc>
              <Owned>You have {owned[item.id] ?? 0}</Owned>
            </Info>
            <Button
              disabled={short || buyingId !== null}
              title={short ? "Not enough Lis" : undefined}
              onClick={() => buy(item)}
            >
              {buyingId === item.id ? "..." : "Buy"}
              <Amount>
                <LisIcon src="/icons/Lis.png" alt="" />
                {item.cost.toLocaleString()}
              </Amount>
            </Button>
          </Item>
        );
      })}
      <Divider />
      <Footer>
        You have
        <Amount>
          <LisIcon src="/icons/Lis.png" alt="" />
          {balance.toLocaleString()}
        </Amount>
      </Footer>
      {message && <Message $error={message.error}>{message.text}</Message>}
    </Popup>
  );
});

export default FarmVendorShop;
