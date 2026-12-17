import { useEffect, useRef, useCallback, useState } from "react";
import { createPortal } from "react-dom";
import * as S from "./GameStyles";
import {
  preloadMap,
  createMap,
  ensureMapLoaded,
  getMap,
  DEFAULT_MAP,
} from "../game/MapManager";
import SocketManager from "../network/SocketManager";
import MultiplayerHandler from "../game/MultiplayerHandler";
import { createPhaserGame } from "../game/PhaserConfig";
import { fetchOutfit, updateOutfit } from "../api/items";
import { fetchFarm, plantSeed, harvestPlot, destroyPlot } from "../api/farm";
import ChatBox from "./ChatBox";
import LoadingOverlay from "./LoadingOverlay";
import PlayerProfile from "./PlayerProfile";
import PlayerContextMenu from "./PlayerContextMenu";
import PlantPicker from "./PlantPicker";
import PlotPopup from "./PlotPopup";
import FarmVendorShop from "./FarmVendorShop";
import PlanterSystem, {
  SEEDS,
  GROW_MS,
  FERTILIZED_GROW_MS,
  PLOT_COUNT,
  SHELF_W,
  getSeed,
} from "../game/PlanterSystem";
import FarmVendor from "../game/FarmVendor";
import Npc from "../game/Npc";
import GreenhouseRoom from "../game/GreenhouseRoom";
import SeedField from "../game/SeedField";
import ShellSystem from "../game/ShellSystem";
import RainSystem from "../game/RainSystem";
import ShellMatchGame from "./ShellMatchGame";
import MinePanel from "./MinePanel";
import MineRoom from "../game/MineRoom";
import { consumeItem } from "../api/consumables";
import { fetchNpcs } from "../api/npcs";
import NpcDialogue from "./NpcDialogue";
import PlayerManager from "../game/PlayerManager";
import MovementManager from "../game/MovementManager";
import {
  preloadLocalPlayer,
  createLocalPlayer,
  updateLocalPlayer,
  repositionLocalPlayer,
} from "../game/LocalPlayer";
import { getSlotKey, getConflictSlots, LAYER_ORDER } from "../game/avatar/LayerConfig.js";

/**
 * Consumables that can be mixed into a plot when sowing it, keyed by the
 * catalogue id in fv-game-back/lib/consumables.js. `flag` is the plantSeed()
 * option it sets.
 */
const FARM_BUFFS = [
  { id: "fertilizer",        flag: "fertilize", effect: "Grows 50% faster" },
  { id: "protection_potion", flag: "protect",   effect: "Can't be destroyed" },
];

/** World y of the floor the Farm's shelf stands on; players walk below it. */
const SHELF_BOTTOM = 880;

// The Mine's back wall meets the floor here (world px); players walk below it.
const MINE_FLOOR_Y = 600;
// Clears Mining Fatigue — catalogue id in fv-game-back/lib/consumables.js.
const MINER_TONIC = "miner_tonic";

export default function Game({ user, onEquippedChange, onOutfitChange, onSkinColorChange, equipRef, unequipRef, applyLookBatchRef, changeMapRef, onSocketReady, onOnlinePlayersChange, onMapChange, onCoinsEarned, onXpEarned, seedInventory, onSeedCountChange, consumables, onConsumablesChange, onBalancesChanged }) {
  const gameRef = useRef(null);
  const socketRef = useRef(null);
  const mpRef = useRef(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [whisperMessages, setWhisperMessages] = useState([]);
  const [onlinePlayers, setOnlinePlayers] = useState([]);
  const [viewedProfile, setViewedProfile] = useState(null);
  const [worldPlayerMenu, setWorldPlayerMenu] = useState(null);
  const [loadProgress, setLoadProgress] = useState(0);
  const [loadingReady, setLoadingReady] = useState(false);
  const equippedRef = useRef({});
  const outfitRef = useRef({});
  const skinColorRef = useRef(null);
  const outfitSaveTimerRef = useRef(null);
  const pendingOutfitPayloadRef = useRef(null);
  const chatBoxRef = useRef(null);
  const worldMenuRef = useRef(null);

  // Phaser-side refs — written in create(), read in React callbacks.
  const localPlayerRef = useRef(null);
  const sceneRef = useRef(null);
  const movementRef = useRef(null);
  // Mutable holder so the Phaser update loop always reads the live zone list
  // rather than the array captured when the scene was created.
  const worldRef = useRef({ mapId: DEFAULT_MAP, walkableZones: [] });
  const teleportingRef = useRef(false);
  // Label of the map being travelled to, or null when not teleporting.
  const [teleportTo, setTeleportTo] = useState(null);
  const [teleportProgress, setTeleportProgress] = useState(1);

  // Farm props (Farm map only): one PlanterSystem per bed, left to right. Each
  // owns its own plot state; React only renders the popups and the payout
  // toast on top of them. The beds are shared — every player on the Farm sees
  // the same plots, kept in step over the socket.
  const plantersRef = useRef([]);
  // The gardener NPC who sells Fertilizer and Protection Potions.
  const vendorRef = useRef(null);
  // Standing NPCs declared by the active map's `npcs` list.
  const npcsRef = useRef([]);
  // The greenhouse interior drawn around the shelf.
  const roomRef = useRef(null);
  // { x, y } while her shop is open.
  const [vendorShop, setVendorShop] = useState(null);
  const vendorShopRef = useRef(null);
  // { info, x, y } while a planted plot's popup is open — see PlotPopup.
  const [plotTarget, setPlotTarget] = useState(null);
  const plotTargetRef = useRef(null);
  // The server's growing times, for the seed picker's "ripens in" line.
  const growTimesRef = useRef({ growMs: GROW_MS, fertilizedGrowMs: FERTILIZED_GROW_MS });
  // Read by the Phaser callbacks, which outlive any one render.
  const userIdRef = useRef(user?.id);
  userIdRef.current = user?.id;
  // Seeds lying on the ground, on maps that drop them (the Garden).
  const seedFieldRef = useRef(null);
  // Decorative shell on the Beach — clicking it opens the match-3 minigame.
  const shellRef = useRef(null);
  const rainRef = useRef(null);
  const [shellGameOpen, setShellGameOpen] = useState(false);
  // The Mine: its scenery (which also draws the pick and payout floaters), and
  // the server's latest mining state for the panel — null until it arrives.
  const mineRoomRef = useRef(null);
  const [onMine, setOnMine] = useState(false);
  const [mineState, setMineState] = useState(null);
  // { index, x, y, fertilize, protect } — the plot the seed picker is open
  // for, and which buffs are switched on for it
  const [plantMenu, setPlantMenu] = useState(null);
  const plantMenuRef = useRef(null);
  // Server clock minus this machine's, measured when the farm is fetched. The
  // planter grows against it so a plot can't look ripe here before the server
  // will let it be harvested.
  const serverOffsetRef = useRef(0);
  // { type, amount, id } for a payout, or { text, id } for a notice
  const [harvestToast, setHarvestToast] = useState(null);
  const harvestToastTimerRef = useRef(null);
  // Read inside the Phaser callbacks, which are created once — keep the live
  // props here so a harvest always reaches the current handlers.
  const onCoinsEarnedRef = useRef(onCoinsEarned);
  onCoinsEarnedRef.current = onCoinsEarned;
  const onXpEarnedRef = useRef(onXpEarned);
  onXpEarnedRef.current = onXpEarned;
  const onSeedCountChangeRef = useRef(onSeedCountChange);
  onSeedCountChangeRef.current = onSeedCountChange;
  const onConsumablesChangeRef = useRef(onConsumablesChange);
  onConsumablesChangeRef.current = onConsumablesChange;
  const onBalancesChangedRef = useRef(onBalancesChanged);
  onBalancesChangedRef.current = onBalancesChanged;

  // NPCs come from the server (npcs table, edited in the admin NPC editor).
  // The roster is fetched once.
  const npcRosterRef = useRef(null);
  const [npcDialog, setNpcDialog] = useState(null);
  const npcDialogRef = useRef(null);

  const showToast = useCallback((toast) => {
    setHarvestToast({ ...toast, id: Date.now() });
    clearTimeout(harvestToastTimerRef.current);
    harvestToastTimerRef.current = setTimeout(() => setHarvestToast(null), 1800);
  }, []);

  /** The bed a farm-wide plot index belongs to. */
  const planterFor = (plotIndex) => plantersRef.current[Math.floor(plotIndex / PLOT_COUNT)];

  // Sowing costs a seed from the bag, plus a Fertilizer and/or Protection
  // Potion if any were switched on. The server claims the plot and spends them
  // together, so a refused plant never costs anything and whatever was spent
  // always leaves something growing.
  const handleSowSeed = useCallback(async (plotIndex, seedId, buffs) => {
    try {
      const { plot, count, owned } = await plantSeed(plotIndex, seedId, buffs);
      onSeedCountChangeRef.current?.(seedId, count);
      if (owned) onConsumablesChangeRef.current?.(owned);
      planterFor(plot.plotIndex)?.setPlot(plot);
    } catch (err) {
      showToast({ text: err.message || "That seed wouldn't go in" });
    }
  }, [showToast]);

  // Pulling up someone else's plant. The server checks it isn't protected and
  // tells everyone on the Farm — the owner too, wherever they are.
  const handleDestroyPlot = useCallback(async (plotIndex) => {
    const info = planterFor(plotIndex)?.plotInfo(plotIndex);
    try {
      await destroyPlot(plotIndex);
      planterFor(plotIndex)?.remove(plotIndex, "destroyed");
      if (info) showToast({ text: `You destroyed ${info.ownerName}'s ${getSeed(info.seedId).name}` });
    } catch (err) {
      showToast({ text: err.message || "That plant wouldn't budge" });
    }
  }, [showToast]);

  // Harvesting is the server's call: it checks ripeness against its own clock,
  // clears the plot and banks the payout. The bed only clears once that lands.
  const handleHarvestPlot = useCallback(async (plotIndex) => {
    try {
      const result = await harvestPlot(plotIndex);
      planterFor(plotIndex)?.collect(plotIndex);
      onBalancesChangedRef.current?.(result);
      if (result.reward) showToast({ type: result.reward.type, amount: result.reward.amount });
    } catch (err) {
      planterFor(plotIndex)?.cancelHarvest(plotIndex);
      showToast({ text: err.message || "That plant wouldn't come up" });
    }
  }, [showToast]);

  // The NPCs standing on `map`, from the server roster. Safe to call again
  // (the roster arriving after the map was built): it replaces what's there.
  const spawnNpcs = useCallback((scene, map) => {
    npcsRef.current.forEach((n) => n.destroy());
    npcsRef.current = (npcRosterRef.current || [])
      .filter((npc) => npc.mapId === map.id)
      .map((npc) => {
        const sprite = new Npc(scene, {
          id: npc.id,
          name: npc.name,
          title: npc.title,
          sign: npc.sign,
          image: npc.image,
          portrait: npc.portrait,
          imageHeight: npc.imageHeight,
          flip: npc.flip,
          x: Math.round(map.width * npc.x),
          y: Math.round(map.height * npc.y),
          onClick: () => {
            setNpcDialog({ npcId: npc.id, opened: Date.now(), portrait: null });
            sprite.portrait().then((url) =>
              setNpcDialog((d) => (d && d.npcId === npc.id ? { ...d, portrait: url } : d))
            );
          },
        });
        // Render the dialogue portrait ahead of time so it's there on the first click.
        scene.time.delayedCall(300, () => { if (sprite.sprite?.active) sprite.portrait(); });
        return sprite;
      });
  }, []);

  // Rebuilds (or tears down) a map's props for whichever map just became
  // active: the Farm's planters and gardener, the Garden's seed drops, and the
  // Beach's shell. Each one lives only as long as the map that declares it.
  const mountMapProps = useCallback((scene, map) => {
    plantersRef.current.forEach((p) => p.destroy());
    plantersRef.current = [];
    vendorRef.current?.destroy();
    vendorRef.current = null;
    npcsRef.current.forEach((n) => n.destroy());
    npcsRef.current = [];
    roomRef.current?.destroy();
    roomRef.current = null;
    seedFieldRef.current?.destroy();
    seedFieldRef.current = null;
    shellRef.current?.destroy();
    shellRef.current = null;
    rainRef.current?.destroy();
    rainRef.current = null;
    mineRoomRef.current?.destroy();
    mineRoomRef.current = null;
    setOnMine(!!map.mining);
    setMineState(null);
    setShellGameOpen(false);
    setPlantMenu(null);
    setPlotTarget(null);
    setVendorShop(null);

    // Seed drops. The server pushes the current ground state on join and on
    // every teleport, so a fresh field fills itself in; asking again covers a
    // field mounted after that push (a reconnect, say).
    if (map.seeds) {
      seedFieldRef.current = new SeedField(scene, {
        onPickup: (dropId) => socketRef.current?.pickupSeed(dropId),
      });
      socketRef.current?.requestSeeds();
    }

    setNpcDialog(null);
    spawnNpcs(scene, map);

    if (map.shell) {
      shellRef.current = new ShellSystem(scene, {
        x: Math.round(map.width * 0.5) + 600,
        y: Math.round(map.height * 0.8),
        onClick: () => setShellGameOpen(true),
      });
    }

    if (map.weather === "rain") {
      rainRef.current = new RainSystem(scene);
    }

    // The Mine: a tunnel drawn in code, walkable only on its floor. The server
    // pushes the mining state on arrival; asking again covers a reconnect.
    if (map.room === "mine") {
      const floorY = MINE_FLOOR_Y;
      mineRoomRef.current = new MineRoom(scene, { width: map.width, height: map.height, floorY });
      // Zones drawn in the admin Maps page win over the built-in floor.
      if (!worldRef.current.customZones) worldRef.current.walkableZones = [[
        [0, floorY + 60],
        [map.width, floorY + 60],
        [map.width, map.height],
        [0, map.height],
      ]];
      socketRef.current?.requestMineState();
    }

    if (!map.planter) return;

    // One big greenhouse shelf of pots standing at the back of the field. It
    // belongs to nobody — any visitor can sow into any empty pot. Kept in an
    // array so every other piece of farm code can stay agnostic about how many
    // shelves there are.
    const shelfX = Math.round(map.width * 0.42);
    if (map.room === "greenhouse") {
      roomRef.current = new GreenhouseRoom(scene, {
        width: map.width,
        height: map.height,
        floorY: SHELF_BOTTOM,
        shelfLeft: shelfX - SHELF_W / 2,
        shelfRight: shelfX + SHELF_W / 2,
      });
    }
    const planters = [
      new PlanterSystem(scene, {
        centerX: shelfX,
        bottom: SHELF_BOTTOM,
        plotOffset: 0,
        name: "GREENHOUSE",
        localUserId: userIdRef.current,
        timeOffset: serverOffsetRef.current,
        onPlotClick: (index, pos) => {
          setPlotTarget(null);
          setPlantMenu({ index, x: pos.clientX, y: pos.clientY, fertilize: false, protect: false });
        },
        onHarvest: handleHarvestPlot,
        onPlantClick: (info, pos) => {
          setPlantMenu(null);
          setPlotTarget({ info, x: pos.clientX, y: pos.clientY });
        },
      }),
    ];
    plantersRef.current = planters;

    // Keep the player on the floor in front of the shelf, so they can never
    // wander in behind it.
    const groundTop = SHELF_BOTTOM + 8;
    if (!worldRef.current.customZones) worldRef.current.walkableZones = [[
      [0, groundTop],
      [map.width, groundTop],
      [map.width, map.height],
      [0, map.height],
    ]];

    // The gardener stands on the floor to the right of the shelf.
    if (map.vendor) {
      vendorRef.current = new FarmVendor(scene, {
        x: Math.round(shelfX + SHELF_W / 2 + 140),
        y: groundTop + 80,
        onClick: (pos) => {
          setPlantMenu(null);
          setPlotTarget(null);
          setVendorShop({ x: pos.clientX, y: pos.clientY });
        },
      });
    }

    // Fill the beds in from the server. Anything sown before has been growing
    // in the meantime, so it comes back part-grown — or ripe. Changes after
    // this arrive over the socket (farm:plot / farm:cleared).
    const askedAt = Date.now();
    fetchFarm()
      .then(({ plots, growMs, fertilizedGrowMs, now }) => {
        if (plantersRef.current !== planters) return;
        // Blame half the round trip on each direction, so the offset doesn't
        // absorb the whole latency and start ripening plots early.
        serverOffsetRef.current = now - (askedAt + (Date.now() - askedAt) / 2);
        growTimesRef.current = {
          growMs: growMs ?? GROW_MS,
          fertilizedGrowMs: fertilizedGrowMs ?? FERTILIZED_GROW_MS,
        };
        for (const planter of planters) {
          planter.timeOffset = serverOffsetRef.current;
          planter.load(plots);
        }
      })
      .catch(() => showToast({ text: "Couldn't load the farm" }));
  }, [handleHarvestPlot, showToast, spawnNpcs]);

  useEffect(() => {
    let cancelled = false;
    let game = null;
    let socketManager = null;

    let assetsLoaded = false;
    let stateReceived = false;
    const updateReady = () => {
      if (assetsLoaded && stateReceived) setLoadingReady(true);
    };

    (async () => {
      const outfitData = await fetchOutfit().catch(() => null);
      if (cancelled) return;
      const savedOutfit = outfitData?.outfit || null;
      skinColorRef.current = outfitData?.skinColor || null;
      onSkinColorChange?.(skinColorRef.current);
      setLoadProgress(p => Math.max(p, 0.1));

      socketManager = new SocketManager();
      socketRef.current = socketManager;
      onSocketReady?.(socketManager);

      socketManager.socket.on("game:state", () => {
        stateReceived = true;
        setLoadProgress(p => Math.max(p, 0.95));
        updateReady();
      });

      // ── Garden seed drops ────────────────────────────
      // The field only exists on maps that drop seeds, so every handler is a
      // no-op elsewhere.
      socketManager.onSeedsState(({ seeds }) => seedFieldRef.current?.sync(seeds));
      socketManager.onSeedSpawned((drop) => seedFieldRef.current?.add(drop));
      socketManager.onSeedRemoved(({ id, by }) =>
        seedFieldRef.current?.remove(id, !!by),
      );
      socketManager.onSeedGranted(({ seedId, count }) => {
        onSeedCountChangeRef.current?.(seedId, count);
        showToast({ text: `Picked up a ${getSeed(seedId).name} seed` });
      });
      socketManager.onSeedError(({ message }) => showToast({ text: message }));

      // ── Shared Farm ──────────────────────────────────
      // Every sowing, harvest and destruction on the Farm is broadcast to
      // everyone standing there. Our own actions come back too; the beds treat
      // those repeats as no-ops. A popup open on a plot that just changed is
      // describing something that's gone, so it closes.
      const closePopupOn = (plotIndex) =>
        setPlotTarget((prev) => (prev?.info.plotIndex === plotIndex ? null : prev));
      socketManager.onFarmPlot((plot) => {
        const planter = planterFor(plot.plotIndex);
        if (planter?.setPlot(plot)) closePopupOn(plot.plotIndex);
      });
      socketManager.onFarmCleared(({ plotIndex, reason }) => {
        planterFor(plotIndex)?.remove(plotIndex, reason);
        closePopupOn(plotIndex);
      });
      socketManager.onFarmDestroyed(({ seedId, by }) =>
        showToast({ text: `${by} destroyed your ${getSeed(seedId).name}!` }),
      );

      // ── The Mine ─────────────────────────────────────
      // The server runs the session; we just show it. Payouts are already
      // banked when they arrive, so the balance is replaced, not added to.
      socketManager.onMineState((state) => {
        setMineState({ ...state, receivedAt: Date.now() });
        mineRoomRef.current?.setMining(state.mining);
      });
      socketManager.onMinePayout(({ amount, coins }) => {
        if (coins !== undefined) onBalancesChangedRef.current?.({ coins });
        if (amount > 0) mineRoomRef.current?.showPayout(localPlayerRef.current?.sprite, amount);
      });
      socketManager.onMineError(({ message }) => showToast({ text: message }));

      const mp = new MultiplayerHandler(socketManager, {
        setChatMessages,
        setWhisperMessages,
        setOnlinePlayers,
      });

      mp.onNameUpdate = (userId, name) => {
        setViewedProfile(prev =>
          prev && String(prev.userId) === String(userId) ? { ...prev, name } : prev
        );
      };
      mp.onBioUpdate = (userId, bio) => {
        setViewedProfile(prev =>
          prev && String(prev.userId) === String(userId) ? { ...prev, bio } : prev
        );
      };
      mp.onBadgeUpdate = (userId, badge) => {
        setViewedProfile(prev =>
          prev && String(prev.userId) === String(userId) ? { ...prev, selectedBadge: badge } : prev
        );
      };
      mp.onPlayerClick = (id, name, clientX, clientY, userId) => {
        setWorldPlayerMenu(prev => {
          if (prev?.id === id) return prev;
          const flipLeft = clientX + 208 > window.innerWidth;
          return { id, name, userId, flipLeft };
        });
      };
      mpRef.current = mp;

      if (savedOutfit) {
        const outfitMap = {};
        const fullOutfit = {};
        for (const [cat, item] of Object.entries(savedOutfit)) {
          if (item?.itemId && LAYER_ORDER.includes(cat)) {
            outfitMap[cat] = item.itemId;
            fullOutfit[cat] = { itemId: item.itemId, imageUrl: item.imageUrl, subcategory: item.subcategory };
          }
        }
        equippedRef.current = outfitMap;
        outfitRef.current = fullOutfit;
        onEquippedChange(outfitMap);
        onOutfitChange(fullOutfit);
      }

      function preload() {
        this.load.on("loaderror", file => {
          if (file.key !== "colliders" && file.key !== "walkable-zones") console.error("Load error:", file.key);
        });
        this.load.on("progress", value => setLoadProgress(0.1 + value * 0.75));
        preloadMap(this);
        preloadLocalPlayer(this);
        this.load.image("shell", "/assets/shell/shell.png");
      }

      function create() {
        const { map, walkableZones, customZones, spawn } = createMap(this, DEFAULT_MAP);
        worldRef.current = { mapId: map.id, walkableZones, customZones };
        sceneRef.current = this;
        mountMapProps(this, map);

        const playerMgr  = new PlayerManager();
        const movement   = new MovementManager(map.width, map.height);
        const cursors    = this.input.keyboard.createCursorKeys();
        // createCursorKeys() captures Space by default, which calls preventDefault()
        // on every Space keydown page-wide (even while typing in HTML inputs/textareas
        // like the profile's About Me or Mail fields). Space isn't used for movement,
        // so release the capture.
        this.input.keyboard.removeCapture(32);

        movementRef.current = movement;

        const gender = user?.gender || "female";
        const localP = createLocalPlayer(this, spawn.x, spawn.y, user?.name || "Player", gender);
        localPlayerRef.current = localP;

        // Camera follows local player.
        this.cameras.main.setBounds(0, 0, map.width, map.height);
        this.cameras.main.startFollow(localP.sprite, false, 1, 1);

        // Click-to-move. A click that landed on an interactive object (a
        // planter plot, say) is that object's to handle — the seed picker only
        // closes when the click went to bare ground.
        this.input.on("pointerdown", pointer => {
          if (teleportingRef.current) return;
          if (this.input.hitTestPointer(pointer).length > 0) return;
          setPlantMenu(null);
          setPlotTarget(null);
          setVendorShop(null);
          setNpcDialog(null);
          movement.handleClick(this, pointer, worldRef.current.walkableZones);
        });

        mp.setGameObjects(this, playerMgr);
        mp.localSprite = localP.sprite;
        mp.onMapChange = (mapId) => {
          worldRef.current.mapId = mapId;
          onMapChange?.(mapId);
        };
        mp.join(user?.name || "Player", user?.id, gender, spawn.x, spawn.y, map.id);
        mp.wire();

        let lastSentX    = spawn.x;
        let lastSentY    = spawn.y;
        let lastSentAnim = null;

        this.events.on("update", (_, delta) => {
          movement.step(localP.sprite, cursors, worldRef.current.walkableZones, delta / 1000);

          const lx   = localP.sprite._logicalX;
          const ly   = localP.sprite._logicalY;
          const anim = movement.currentAnimName;

          localP.sprite.setPosition(lx, ly);

          // Hold moves back mid-teleport so we don't broadcast new-map
          // coordinates into the room we're still leaving.
          if (!teleportingRef.current && (lx !== lastSentX || ly !== lastSentY || anim !== lastSentAnim)) {
            mp.sendMove({
              x:     lx,
              y:     ly,
              anim:  anim,
              frame: Number(localP.sprite.frame.name),
              t:     performance.now(),
            });
            lastSentX    = lx;
            lastSentY    = ly;
            lastSentAnim = anim;
          }

          updateLocalPlayer(localP, delta);
          mp.localChatBubble.updatePosition(localP.sprite);
          playerMgr.interpolate(delta);
          for (const planter of plantersRef.current) planter.update();
          mineRoomRef.current?.update(localP.sprite);
        });

        assetsLoaded = true;
        setLoadProgress(p => Math.max(p, 0.85));
        updateReady();
      }

      if (cancelled) return;
      game = createPhaserGame(gameRef.current, { preload, create });
    })();

    return () => {
      cancelled = true;
      clearTimeout(harvestToastTimerRef.current);
      plantersRef.current = [];
      vendorRef.current = null;
      npcsRef.current = [];
      roomRef.current = null;
      seedFieldRef.current = null;
      shellRef.current = null;
      rainRef.current = null;
      mineRoomRef.current = null;
      socketManager?.disconnect();
      game?.destroy(true);
    };
  }, []);

  // Teleport: fetch the target map's assets, rebuild the world, reposition the
  // avatar at its spawn, and ask the server to move us into that map's room.
  const handleChangeMap = useCallback(async (mapId) => {
    const scene = sceneRef.current;
    const mp    = mpRef.current;
    const localP = localPlayerRef.current;
    if (!scene || !mp || !localP) return;
    if (teleportingRef.current) return;
    if (worldRef.current.mapId === mapId) return;

    const target = getMap(mapId);
    teleportingRef.current = true;
    setTeleportTo(target.label);
    // Maps with no artwork (path: null) have nothing to fetch — skip the bar.
    setTeleportProgress(!target.path || scene.textures.exists(target.texture) ? 1 : 0);

    try {
      await ensureMapLoaded(scene, target.id, setTeleportProgress);
      if (!localP.sprite.scene) return; // scene torn down while loading

      // Drop everyone from the old room before the new roster arrives.
      mp.playerManager?.clearAll();
      setChatMessages([]);

      const { map, walkableZones, customZones, spawn } = createMap(scene, target.id);
      worldRef.current = { mapId: map.id, walkableZones, customZones };

      const movement = movementRef.current;
      if (movement) {
        movement.reset();
        movement.mapWidth  = map.width;
        movement.mapHeight = map.height;
      }

      repositionLocalPlayer(localP, spawn.x, spawn.y);
      scene.cameras.main.setBounds(0, 0, map.width, map.height);
      scene.cameras.main.centerOn(spawn.x, spawn.y);

      mountMapProps(scene, map);

      onMapChange?.(map.id);

      mp.changeMap(map.id, spawn.x, spawn.y);
    } finally {
      teleportingRef.current = false;
      setTeleportTo(null);
    }
  }, [mountMapProps]);

  if (changeMapRef) changeMapRef.current = handleChangeMap;

  const handleEquip = useCallback((item) => {
    const mp          = mpRef.current;
    const slotKey     = getSlotKey(item.category, item.subcategory);
    const effectiveId = item.itemId ?? item._id;

    // Resolve conflicts (onePiece ↔ tops/bottoms)
    const conflictSlots = getConflictSlots(item.category, equippedRef.current);

    const next = { ...equippedRef.current };
    for (const slot of conflictSlots) delete next[slot];
    next[slotKey] = item._id ?? effectiveId;
    equippedRef.current = next;
    onEquippedChange(next);

    const nextOutfit = { ...outfitRef.current };
    for (const slot of conflictSlots) delete nextOutfit[slot];
    nextOutfit[slotKey] = { itemId: effectiveId, imageUrl: item.imageUrl, subcategory: item.subcategory };
    outfitRef.current = nextOutfit;
    onOutfitChange(nextOutfit);

    mp?.sendOutfitChange(nextOutfit, skinColorRef.current);

    pendingOutfitPayloadRef.current = nextOutfit;
    clearTimeout(outfitSaveTimerRef.current);
    outfitSaveTimerRef.current = setTimeout(
      () => updateOutfit(pendingOutfitPayloadRef.current, skinColorRef.current).catch(() => {}),
      50,
    );
  }, []);

  const handleUnequip = useCallback((slotKey) => {
    const mp = mpRef.current;

    const next = { ...equippedRef.current };
    delete next[slotKey];
    equippedRef.current = next;
    onEquippedChange(next);

    const nextOutfit = { ...outfitRef.current };
    delete nextOutfit[slotKey];
    outfitRef.current = nextOutfit;
    onOutfitChange(nextOutfit);

    mp?.sendOutfitChange(nextOutfit, skinColorRef.current);

    pendingOutfitPayloadRef.current = nextOutfit;
    clearTimeout(outfitSaveTimerRef.current);
    outfitSaveTimerRef.current = setTimeout(
      () => updateOutfit(pendingOutfitPayloadRef.current, skinColorRef.current).catch(() => {}),
      50,
    );
  }, []);

  const handleApplyLookBatch = useCallback((equippedSlots, clearSlots, skinColor) => {
    const mp = mpRef.current;

    if (skinColor !== undefined) {
      skinColorRef.current = skinColor || null;
      onSkinColorChange?.(skinColorRef.current);
    }

    const next = { ...equippedRef.current };
    for (const slotKey of clearSlots) delete next[slotKey];
    for (const [slotKey, item] of Object.entries(equippedSlots)) {
      next[slotKey] = item._id ?? item.itemId;
    }
    equippedRef.current = next;
    onEquippedChange(next);

    const nextOutfit = { ...outfitRef.current };
    for (const slotKey of clearSlots) delete nextOutfit[slotKey];
    for (const [slotKey, item] of Object.entries(equippedSlots)) {
      nextOutfit[slotKey] = { itemId: item.itemId ?? item._id, imageUrl: item.imageUrl, subcategory: item.subcategory };
    }
    outfitRef.current = nextOutfit;
    onOutfitChange(nextOutfit);

    mp?.sendOutfitChange(nextOutfit, skinColorRef.current);

    pendingOutfitPayloadRef.current = nextOutfit;
    clearTimeout(outfitSaveTimerRef.current);
    outfitSaveTimerRef.current = setTimeout(
      () => updateOutfit(pendingOutfitPayloadRef.current, skinColorRef.current).catch(() => {}),
      50,
    );
  }, []);

  equipRef.current = handleEquip;
  unequipRef.current = handleUnequip;
  if (applyLookBatchRef) applyLookBatchRef.current = handleApplyLookBatch;

  // Propagate onlinePlayers up so App can pass them to HUD for chess invites
  useEffect(() => {
    onOnlinePlayersChange?.(onlinePlayers);
  }, [onlinePlayers, onOnlinePlayersChange]);

  // Renaming from Settings only updates App's user — repaint our own nameplate.
  // Other clients get the change over the socket (see MultiplayerHandler).
  useEffect(() => {
    localPlayerRef.current?.nameText?.setText(user?.name || "Player");
  }, [user?.name]);

  // Only seeds the player actually holds can be sown, each showing how many
  // are left. The catalogue order is kept so the list doesn't jump around.
  const ownedSeeds = SEEDS.filter((seed) => (seedInventory?.[seed.id] ?? 0) > 0).map(
    (seed) => ({ ...seed, count: seedInventory[seed.id] }),
  );

  // The buffs the seed picker offers, with how many the player holds and
  // whether each is switched on for the plot being sown. Names and icons come
  // from the server's catalogue.
  const plantBuffs = FARM_BUFFS.map((buff) => {
    const item = consumables?.catalogue?.find((c) => c.id === buff.id);
    return {
      id: buff.id,
      name: item?.name ?? buff.id,
      icon: item?.icon ?? "✨",
      effect: buff.effect,
      count: consumables?.owned?.[buff.id] ?? 0,
      on: !!plantMenu?.[buff.flag],
    };
  });
  const { growMs, fertilizedGrowMs } = growTimesRef.current;
  const ripensIn = Math.round((plantMenu?.fertilize ? fertilizedGrowMs : growMs) / 1000);

  const handleSend = useCallback((text) => {
    socketRef.current?.sendChatMessage(text);
  }, []);

  const handleWhisper = useCallback((toId, text) => {
    socketRef.current?.sendWhisper(toId, text);
  }, []);

  // The Farm's popups close on a click anywhere outside them. Canvas clicks are
  // resolved by the Phaser pointerdown handler instead, which also knows when
  // the click landed on another plot or on the gardener.
  useEffect(() => {
    if (!plotTarget) return;
    const onDown = (e) => {
      if (e.target?.tagName === "CANVAS") return;
      if (plotTargetRef.current?.contains(e.target)) return;
      setPlotTarget(null);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [plotTarget]);

  // Load the NPC roster once; if the map is already up, spawn its NPCs now.
  // Retries with backoff, so a backend restart or a blip doesn't leave the world empty.
  useEffect(() => {
    let cancelled = false;
    let timer = null;
    const load = (attempt) => {
      fetchNpcs()
        .then(({ npcs }) => {
          if (cancelled) return;
          npcRosterRef.current = npcs || [];
          const scene = sceneRef.current;
          const map = getMap(worldRef.current.mapId);
          if (scene && map) spawnNpcs(scene, map);
        })
        .catch((err) => {
          if (cancelled) return;
          console.error(`Failed to load NPCs (attempt ${attempt}):`, err);
          timer = setTimeout(() => load(attempt + 1), Math.min(30000, 1000 * 2 ** attempt));
        });
    };
    load(1);
    return () => { cancelled = true; clearTimeout(timer); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!npcDialog) return;
    const onDown = (e) => {
      if (e.target?.tagName === "CANVAS") return;
      if (npcDialogRef.current?.contains(e.target)) return;
      setNpcDialog(null);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [npcDialog]);

  useEffect(() => {
    if (!vendorShop) return;
    const onDown = (e) => {
      if (e.target?.tagName === "CANVAS") return;
      if (vendorShopRef.current?.contains(e.target)) return;
      setVendorShop(null);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [vendorShop]);

  useEffect(() => {
    if (!plantMenu) return;
    const onDown = (e) => {
      // Canvas clicks are resolved by the Phaser pointerdown handler above.
      if (e.target?.tagName === "CANVAS") return;
      if (plantMenuRef.current?.contains(e.target)) return;
      setPlantMenu(null);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [plantMenu]);

  useEffect(() => {
    if (!worldPlayerMenu) return;
    let handler;
    const id = setTimeout(() => {
      handler = (e) => {
        if (!worldMenuRef.current?.contains(e.target)) setWorldPlayerMenu(null);
      };
      document.addEventListener("mousedown", handler);
    }, 0);
    return () => {
      clearTimeout(id);
      if (handler) document.removeEventListener("mousedown", handler);
    };
  }, [worldPlayerMenu]);

  useEffect(() => {
    if (!worldPlayerMenu) return;
    const { id } = worldPlayerMenu;
    let flipLeft = worldPlayerMenu.flipLeft;
    let frameId;
    const MENU_W = 228; // 200px content + 10px left pad + 10px right pad + 8px translate

    function toVP(wx, wy, cam, appScale, cx, cy) {
      return {
        x: (wx - cam.scrollX) * cam.zoom * appScale + cx - 960 * appScale,
        y: (wy - cam.scrollY) * cam.zoom * appScale + cy - 540 * appScale,
      };
    }

    function tick() {
      const el = worldMenuRef.current;
      const other = mpRef.current?.playerManager?.otherPlayers.get(id);

      if (!el || !other?.sprite?.scene) { frameId = requestAnimationFrame(tick); return; }

      const sprite = other.sprite;
      const cam    = sprite.scene.cameras.main;
      const appScale = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
      const cx = window.innerWidth  / 2;
      const cy = window.innerHeight / 2;

      // Visible game area in viewport px (accounts for letterboxing)
      const gameW      = 1920 * appScale;
      const gameH      = 1080 * appScale;
      const gameLeft   = cx - gameW / 2;
      const gameRight  = cx + gameW / 2;
      const gameTop    = cy - gameH / 2;
      const gameBottom = cy + gameH / 2;

      // Close as soon as the sprite's center leaves the camera's visible world area
      const wv = cam.worldView;
      if (
        sprite.x < wv.x || sprite.x > wv.x + wv.width ||
        sprite.y < wv.y || sprite.y > wv.y + wv.height
      ) {
        setWorldPlayerMenu(null);
        return;
      }

      // Compute both side anchors (shoulder height)
      const shoulderY   = sprite.y - sprite.displayHeight * 0.72;
      const rightAnchor = toVP(sprite.x + sprite.displayWidth * 0.25, shoulderY, cam, appScale, cx, cy);
      const leftAnchor  = toVP(sprite.x - sprite.displayWidth * 0.25, shoulderY, cam, appScale, cx, cy);

      // Flip before menu edge reaches the game area boundary (guard against fast movement)
      const FLIP_GUARD = 6;
      if (!flipLeft && rightAnchor.x + MENU_W > gameRight - FLIP_GUARD) flipLeft = true;
      else if (flipLeft && leftAnchor.x - MENU_W < gameLeft + FLIP_GUARD) flipLeft = false;

      const anchor = flipLeft ? leftAnchor : rightAnchor;
      el.style.left      = anchor.x + 'px';
      el.style.top       = Math.max(gameTop + 4, Math.min(anchor.y, gameBottom - 280)) + 'px';
      el.style.transform = flipLeft ? 'translate(calc(-100% - 8px), 0)' : 'translate(8px, 0)';

      frameId = requestAnimationFrame(tick);
    }

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [worldPlayerMenu?.id]);

  return (
    <S.Container>
      <S.GameWrapper ref={gameRef} />
      <LoadingOverlay progress={loadProgress} ready={loadingReady} />
      {teleportTo && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            zIndex: 500,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 16,
            background: "rgba(18, 6, 40, 0.82)",
            backdropFilter: "blur(6px)",
            color: "rgba(235, 220, 255, 0.9)",
            fontFamily: "Quicksand, Nunito, Poppins, sans-serif",
            fontSize: 20,
            letterSpacing: 1.4,
            pointerEvents: "all",
          }}
        >
          <div>Travelling to {teleportTo}…</div>
          <div style={{ width: 260, height: 8, borderRadius: 999, background: "rgba(255,255,255,0.12)", overflow: "hidden" }}>
            <div
              style={{
                width: `${Math.round(Math.max(0, Math.min(1, teleportProgress)) * 100)}%`,
                height: "100%",
                borderRadius: 999,
                background: "linear-gradient(90deg, #ff7eb9 0%, #7afcff 100%)",
                transition: "width 180ms ease-out",
              }}
            />
          </div>
        </div>
      )}
      <ChatBox
        ref={chatBoxRef}
        messages={chatMessages}
        whispers={whisperMessages}
        players={onlinePlayers}
        myId={socketRef.current?.id}
        myName={user?.name || "Player"}
        onSend={handleSend}
        onWhisper={handleWhisper}
        onViewProfile={setViewedProfile}
      />
      {viewedProfile && (
        <PlayerProfile
          onClose={() => setViewedProfile(null)}
          playerName={viewedProfile.name}
          outfit={viewedProfile.outfit}
          gender={viewedProfile.gender}
          skinColor={viewedProfile.skinColor ?? null}
          bio={viewedProfile.bio}
          selectedBadge={viewedProfile.selectedBadge}
          currentUserId={user?.id || null}
          currentUserName={user?.name || ""}
          targetUserId={viewedProfile.userId || null}
          socket={socketRef.current}
          gems={user?.gems ?? 0}
          onBalancesChanged={onBalancesChanged}
        />
      )}
      {harvestToast && (
        <div
          key={harvestToast.id}
          style={{
            position: "absolute",
            left: "50%",
            top: 120,
            transform: "translateX(-50%)",
            zIndex: 400,
            padding: "12px 26px",
            borderRadius: 999,
            background: "rgba(28, 10, 58, 0.9)",
            border: `1px solid ${
              harvestToast.text
                ? "rgba(200, 180, 235, 0.5)"
                : harvestToast.type === "xp"
                ? "rgba(120, 200, 255, 0.6)"
                : "rgba(255, 211, 77, 0.55)"
            }`,
            boxShadow: "0 10px 30px rgba(0, 0, 0, 0.45)",
            color: harvestToast.text
              ? "#e6dcff"
              : harvestToast.type === "xp"
              ? "#bfe9ff"
              : "#ffe9a8",
            fontFamily: "Quicksand, Nunito, Poppins, sans-serif",
            fontSize: 22,
            fontWeight: 700,
            letterSpacing: 0.6,
            pointerEvents: "none",
          }}
        >
          {harvestToast.text ??
            `+${harvestToast.amount.toLocaleString()} ${harvestToast.type === "xp" ? "XP" : "coins"}`}
        </div>
      )}
      {plantMenu && createPortal(
        <PlantPicker
          ref={plantMenuRef}
          x={plantMenu.x}
          y={plantMenu.y}
          title="Plant a seed"
          items={ownedSeeds}
          empty="No seeds yet — they drop in the Garden."
          footer={`Ripens in ${ripensIn}s${plantMenu.protect ? " · protected" : ""}`}
          buffs={plantBuffs}
          onToggleBuff={(id) => {
            const { flag } = FARM_BUFFS.find((b) => b.id === id);
            setPlantMenu((prev) => (prev ? { ...prev, [flag]: !prev[flag] } : prev));
          }}
          onPick={(id) =>
            handleSowSeed(plantMenu.index, id, {
              fertilize: plantMenu.fertilize,
              protect: plantMenu.protect,
            })
          }
          onClose={() => setPlantMenu(null)}
        />,
        document.body
      )}
      {plotTarget && createPortal(
        <PlotPopup
          ref={plotTargetRef}
          x={plotTarget.x}
          y={plotTarget.y}
          info={plotTarget.info}
          timeOffset={serverOffsetRef.current}
          onDestroy={handleDestroyPlot}
          onClose={() => setPlotTarget(null)}
        />,
        document.body
      )}
      {vendorShop && createPortal(
        <FarmVendorShop
          ref={vendorShopRef}
          x={vendorShop.x}
          y={vendorShop.y}
          catalogue={consumables?.catalogue}
          owned={consumables?.owned}
          balance={user?.gems ?? 0}
          onOwnedChange={(owned) => onConsumablesChangeRef.current?.(owned)}
          onPurchased={({ gems, vial, owned }) => {
            onBalancesChangedRef.current?.({ gems, vial });
            onConsumablesChangeRef.current?.(owned);
          }}
          onClose={() => setVendorShop(null)}
        />,
        document.body
      )}
      {npcDialog && createPortal(
        <NpcDialogue
          key={`${npcDialog.npcId}-${npcDialog.opened}`}
          ref={npcDialogRef}
          npcId={npcDialog.npcId}
          portrait={npcDialog.portrait}
          onClose={() => setNpcDialog(null)}
        />,
        document.body
      )}
      {onMine && (
        <MinePanel
          state={mineState}
          tonic={(() => {
            const item = consumables?.catalogue?.find((c) => c.id === MINER_TONIC);
            return { name: item?.name, icon: item?.icon, count: consumables?.owned?.[MINER_TONIC] ?? 0 };
          })()}
          onStart={() => socketRef.current?.startMining()}
          onStop={() => socketRef.current?.stopMining()}
          onUseTonic={async () => {
            const { owned, mining } = await consumeItem(MINER_TONIC);
            onConsumablesChangeRef.current?.(owned);
            if (mining) setMineState({ ...mining, receivedAt: Date.now() });
          }}
        />
      )}
      {shellGameOpen && createPortal(
        <ShellMatchGame
          onClose={() => setShellGameOpen(false)}
          onNectarEarned={(amount) => {
            onCoinsEarnedRef.current?.(amount);
            showToast({ type: "coins", amount });
          }}
        />,
        document.body
      )}
      {worldPlayerMenu && createPortal(
        <PlayerContextMenu
          ref={worldMenuRef}
          playerMenu={worldPlayerMenu}
          onClose={() => setWorldPlayerMenu(null)}
          onViewProfile={(data) => { setViewedProfile(data); setWorldPlayerMenu(null); }}
          onOpenWhisper={(p) => { chatBoxRef.current?.openWhisper(p); setWorldPlayerMenu(null); }}
          playerManagerRef={mpRef.current ? { current: mpRef.current.playerManager } : null}
          flipLeft={worldPlayerMenu.flipLeft}
          trackPosition
        />,
        document.body
      )}
    </S.Container>
  );
}
