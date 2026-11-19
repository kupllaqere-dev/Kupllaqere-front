import { io } from "socket.io-client";

export default class SocketManager {
  constructor(url = `${import.meta.env.VITE_API_URL}`) {
    this.socket = io(url);
  }

  join(name, userId, gender, x, y, map) {
    this.socket.emit("player:join", { name, userId, gender, x, y, map });
  }

  /** Ask the server to move us into another map's room. */
  changeMap(map, x, y) {
    this.socket.emit("player:map", { map, x, y });
  }

  /** Server confirmation of a map switch: { map, players }. */
  onMapChanged(callback) {
    this.socket.on("map:changed", callback);
  }

  onGameState(callback) {
    this.socket.on("game:state", callback);
  }

  onPlayerJoined(callback) {
    this.socket.on("player:joined", callback);
  }

  onPlayerLeft(callback) {
    this.socket.on("player:left", callback);
  }

  sendChatMessage(text) {
    this.socket.emit("chat:message", { text });
  }

  onChatMessage(callback) {
    this.socket.on("chat:message", callback);
  }

  sendWhisper(toId, text) {
    this.socket.emit("chat:whisper", { to: toId, text });
  }

  onWhisper(callback) {
    this.socket.on("chat:whisper", callback);
  }

  onChatError(callback) {
    this.socket.on("chat:error", callback);
  }

  requestChatHistory() {
    this.socket.emit("chat:history");
  }

  onChatHistory(callback) {
    this.socket.on("chat:history", callback);
  }

  sendMove(data) {
    this.socket.emit("player:move", data);
  }

  onPlayerMove(callback) {
    this.socket.on("player:move", callback);
  }

  sendOutfitChange(outfit, skinColor = null) {
    this.socket.emit("player:outfit", { outfit, skinColor });
  }

  onPlayerOutfit(callback) {
    this.socket.on("player:outfit", callback);
  }

  onPlayerName(callback) {
    this.socket.on("player:name", callback);
  }

  onPlayerBio(callback) {
    this.socket.on("player:bio", callback);
  }

  onPlayerBadge(callback) {
    this.socket.on("player:badge", callback);
  }

  onFriendsOnline(callback) {
    this.socket.on("friends:online", callback);
  }

  onFriendOnline(callback) {
    this.socket.on("friend:online", callback);
  }

  onFriendOffline(callback) {
    this.socket.on("friend:offline", callback);
  }

  onFriendsRefresh(callback) {
    this.socket.on("friends:refresh", callback);
  }

  onFriendStatus(callback) {
    this.socket.on("friend:status", callback);
  }

  onUserStatus(callback) {
    this.socket.on("user:status", callback);
  }

  onSoulMateRefresh(callback) {
    this.socket.on("soulmate:refresh", callback);
  }

  onMailNew(callback) {
    this.socket.on("mail:new", callback);
  }

  onSessionKicked(callback) {
    this.socket.on("session:kicked", callback);
  }

  // ── Quests ─────────────────────────────────────────
  /** A tracked action ticked one of today's quests forward. */
  onQuestProgress(callback) {
    this.socket.on("quest:progress", callback);
  }

  // ── Shell game (Beach) ─────────────────────────────
  /** Pings the server that a round started, for the "play the shell game" quest. */
  sendShellPlay() {
    this.socket.emit("shell:play");
  }

  /** Pings the server that the bar's final checkpoint was reached. */
  sendShellWin() {
    this.socket.emit("shell:win");
  }

  // ── Chess ──────────────────────────────────────────
  sendChessInvite(targetSocketId) {
    this.socket.emit("chess:invite", { targetSocketId });
  }

  sendChessDecline(inviterSocketId) {
    this.socket.emit("chess:decline", { inviterSocketId });
  }

  sendChessAccept(inviterSocketId) {
    this.socket.emit("chess:accept", { inviterSocketId });
  }

  sendChessMove(opponentSocketId, from, to, promotion) {
    this.socket.emit("chess:move", { opponentSocketId, from, to, promotion });
  }

  sendChessResign(opponentSocketId) {
    this.socket.emit("chess:resign", { opponentSocketId });
  }

  sendChessGameOver(opponentSocketId, result) {
    this.socket.emit("chess:game_over", { opponentSocketId, result });
  }

  onChessRating(callback) {
    this.socket.on("chess:rating", callback);
  }

  onChessInviteReceived(callback) {
    this.socket.on("chess:invite:received", callback);
  }

  onChessDeclineReceived(callback) {
    this.socket.on("chess:decline:received", callback);
  }

  onChessAcceptReceived(callback) {
    this.socket.on("chess:accept:received", callback);
  }

  onChessMoveReceived(callback) {
    this.socket.on("chess:move:received", callback);
  }

  onChessResignReceived(callback) {
    this.socket.on("chess:resign:received", callback);
  }

  // ── Garden seed drops ──────────────────────────────
  /** Ask for the seeds currently on the ground in the map we're standing in. */
  requestSeeds() {
    this.socket.emit("seeds:sync");
  }

  /** Claim a seed by drop id. The server decides who actually gets it. */
  pickupSeed(id) {
    this.socket.emit("seeds:pickup", { id });
  }

  /** Full replacement of the visible drops: { seeds }. */
  onSeedsState(callback) {
    this.socket.on("seeds:state", callback);
  }

  /** A new drop landed: { id, seedId, rarity, x, y }. */
  onSeedSpawned(callback) {
    this.socket.on("seeds:spawned", callback);
  }

  /** A drop is gone — picked up by `by`, or expired when `by` is null. */
  onSeedRemoved(callback) {
    this.socket.on("seeds:removed", callback);
  }

  /** We won a seed: { seedId, rarity, count } — count is the new total held. */
  onSeedGranted(callback) {
    this.socket.on("seeds:granted", callback);
  }

  onSeedError(callback) {
    this.socket.on("seeds:error", callback);
  }

  // ── The Mine ────────────────────────────────────────
  /** Start an AFK mining session. Only honoured while standing in the Mine. */
  startMining() {
    this.socket.emit("mine:start");
  }

  stopMining() {
    this.socket.emit("mine:stop");
  }

  /** Ask for the current mining state again (it is also pushed on entering the Mine). */
  requestMineState() {
    this.socket.emit("mine:sync");
  }

  /**
   * Mining session + fatigue: { mining, stacks, stackExpiresInMs, yieldPct,
   * nextStackInMs, nextPayoutInMs, nextPayout, sessionEarned, ... }. Every
   * time is "ms from now" as of when the server sent it.
   */
  onMineState(callback) {
    this.socket.on("mine:state", callback);
  }

  /** A mining payout landed: { amount, coins } — coins is the new balance. */
  onMinePayout(callback) {
    this.socket.on("mine:payout", callback);
  }

  onMineError(callback) {
    this.socket.on("mine:error", callback);
  }

  // ── Shared Farm ─────────────────────────────────────
  /** Someone sowed a plot on the Farm: the plot, as GET /api/farm lists it. */
  onFarmPlot(callback) {
    this.socket.on("farm:plot", callback);
  }

  /** A Farm plot emptied: { plotIndex, reason: "harvested" | "destroyed", by? }. */
  onFarmCleared(callback) {
    this.socket.on("farm:cleared", callback);
  }

  /** One of our own plants was destroyed: { plotIndex, seedId, by }. Sent wherever we are. */
  onFarmDestroyed(callback) {
    this.socket.on("farm:destroyed", callback);
  }

  // ── Guestbook stickers ─────────────────────────────────────────
  /**
   * Join the realtime room for a profile's guestbook.
   * Must be called when the guestbook overlay opens.
   */
  joinGuestbook(profileUserId) {
    this.socket.emit("guestbook:join", { profileUserId });
  }

  /** Leave the guestbook room (call on overlay close / unmount). */
  leaveGuestbook(profileUserId) {
    this.socket.emit("guestbook:leave", { profileUserId });
  }

  /**
   * Broadcast a confirmed sticker placement to all viewers.
   * payload: { profileUserId, sticker_asset_id, x, y, rotation, scale, z_index }
   */
  sendGuestbookSticker(payload) {
    this.socket.emit("guestbook:addSticker", payload);
  }

  /** Request deletion of a sticker. Server validates ownership. */
  deleteGuestbookSticker(stickerId) {
    this.socket.emit("guestbook:deleteSticker", { stickerId });
  }

  /** Fired when any client adds a sticker to the guestbook. */
  onGuestbookStickerAdded(callback) {
    this.socket.on("guestbook:stickerAdded", callback);
  }

  /** Fired when a sticker is deleted from the guestbook. */
  onGuestbookStickerDeleted(callback) {
    this.socket.on("guestbook:stickerDeleted", callback);
  }

  /** Server validation / capacity errors for guestbook actions. */
  onGuestbookError(callback) {
    this.socket.on("guestbook:error", callback);
  }

  off(event, callback) {
    this.socket.off(event, callback);
  }

  get id() {
    return this.socket.id;
  }

  disconnect() {
    this.socket.disconnect();
  }
}
