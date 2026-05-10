const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  identifier: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  username: { type: String, required: true },
  bio: { type: String, default: "" },
  phone: { type: String, default: "" },
  email: { type: String, default: "" },
  resetToken: { type: String, default: null },
  settings: {
    lastSeenHidden: { type: Boolean, default: false },
    onlineHidden: { type: Boolean, default: false },
    readReceipts: { type: Boolean, default: true },
    messageSound: { type: Boolean, default: true },
    vibration: { type: Boolean, default: true },
    popupNotification: { type: Boolean, default: true },
    theme: { type: String, default: "dark" },
    accentColor: { type: String, default: "#6366f1" },
    chatWallpaper: { type: String, default: "default" },
    bubbleStyle: { type: String, default: "rounded" },
    enterToSend: { type: Boolean, default: true },
    animationEffects: { type: Boolean, default: true },
    amoledMode: { type: Boolean, default: false },
    appLock: { type: Boolean, default: false },
    screenshotProtection: { type: Boolean, default: false }
  },
  createdAt: { type: Date, default: Date.now }
});

const roomSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  owner: { type: String, required: true },
  wallpaper: { type: String, default: "default" },
  createdAt: { type: Date, default: Date.now }
});

const messageSchema = new mongoose.Schema({
  roomCode: { type: String, required: true },
  user: { type: String, required: true },
  msg: { type: String, required: true },
  edited: { type: Boolean, default: false },
  deleted: { type: Boolean, default: false },
  reactions: { type: Object, default: {} },
  readBy: [{ type: String }],
  disappearAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now }
});

module.exports = {
  User: mongoose.model("User", userSchema),
  Room: mongoose.model("Room", roomSchema),
  Message: mongoose.model("Message", messageSchema)
};
