const express = require("express");
const app = express();
const http = require("http").createServer(app);
const io = require("socket.io")(http);
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const path = require("path");
const crypto = require("crypto");

const { User, Room, Message } = require("./models/User");

const JWT_SECRET = process.env.JWT_SECRET || "chatapp_secret_key_2024";
const MONGO_URI = process.env.MONGO_URI || "mongodb+srv://prajapatikunj314_db_user:rWKcer73G979gqfj@cluster0.ss1hbn6.mongodb.net/chatapp?retryWrites=true&w=majority";

app.use(express.json());
app.use(express.static(__dirname));

mongoose.connect(MONGO_URI)
  .then(() => console.log("MongoDB Connected"))
  .catch(err => console.log("MongoDB Error:", err));

// Auth middleware
function authMiddleware(req, res, next) {
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) return res.json({ success: false, msg: "Unauthorized" });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch { res.json({ success: false, msg: "Invalid token" }); }
}

// Register
app.post("/register", async (req, res) => {
  try {
    const { identifier, password, username } = req.body;
    if (!identifier || !password || !username)
      return res.json({ success: false, msg: "Badha fields bharvo" });
    const exists = await User.findOne({ identifier });
    if (exists) return res.json({ success: false, msg: "User already exists" });
    const hashed = await bcrypt.hash(password, 10);
    await User.create({ identifier, password: hashed, username });
    res.json({ success: true, msg: "Registration successful" });
  } catch { res.json({ success: false, msg: "Server error" }); }
});

// Login
app.post("/login", async (req, res) => {
  try {
    const { identifier, password } = req.body;
    const user = await User.findOne({ identifier });
    if (!user) return res.json({ success: false, msg: "User not found" });
    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.json({ success: false, msg: "Wrong password" });
    const token = jwt.sign({ id: user._id, username: user.username }, JWT_SECRET, { expiresIn: "7d" });
    res.json({ success: true, token, username: user.username, settings: user.settings });
  } catch { res.json({ success: false, msg: "Server error" }); }
});

// Forgot Password - generate reset token
app.post("/forgot-password", async (req, res) => {
  try {
    const { identifier } = req.body;
    const user = await User.findOne({ identifier });
    if (!user) return res.json({ success: false, msg: "User not found" });
    const token = crypto.randomBytes(4).toString("hex").toUpperCase();
    user.resetToken = token;
    await user.save();
    // In real app send via email/SMS, here we return it for demo
    res.json({ success: true, resetToken: token, msg: "Reset token generated" });
  } catch { res.json({ success: false, msg: "Server error" }); }
});

// Reset Password with token
app.post("/reset-password", async (req, res) => {
  try {
    const { identifier, resetToken, newPassword } = req.body;
    const user = await User.findOne({ identifier, resetToken });
    if (!user) return res.json({ success: false, msg: "Invalid token or user" });
    user.password = await bcrypt.hash(newPassword, 10);
    user.resetToken = null;
    await user.save();
    res.json({ success: true, msg: "Password reset successful" });
  } catch { res.json({ success: false, msg: "Server error" }); }
});

// Get Account Info
app.get("/account", authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select("-password -resetToken");
    res.json({ success: true, user });
  } catch { res.json({ success: false, msg: "Server error" }); }
});

// Update Account
app.post("/update-account", authMiddleware, async (req, res) => {
  try {
    const { username, bio, phone, email } = req.body;
    const user = await User.findById(req.user.id);
    if (username) user.username = username;
    if (bio !== undefined) user.bio = bio;
    if (phone !== undefined) user.phone = phone;
    if (email !== undefined) user.email = email;
    await user.save();
    const newToken = jwt.sign({ id: user._id, username: user.username }, JWT_SECRET, { expiresIn: "7d" });
    res.json({ success: true, msg: "Updated", username: user.username, token: newToken });
  } catch { res.json({ success: false, msg: "Server error" }); }
});

// Change Password
app.post("/change-password", authMiddleware, async (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body;
    const user = await User.findById(req.user.id);
    const match = await bcrypt.compare(oldPassword, user.password);
    if (!match) return res.json({ success: false, msg: "Old password incorrect" });
    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();
    res.json({ success: true, msg: "Password changed" });
  } catch { res.json({ success: false, msg: "Server error" }); }
});

// Update Settings
app.post("/update-settings", authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    Object.assign(user.settings, req.body);
    user.markModified("settings");
    await user.save();
    res.json({ success: true, settings: user.settings });
  } catch { res.json({ success: false, msg: "Server error" }); }
});

// Create Room
app.post("/create-room", async (req, res) => {
  try {
    const { name, owner } = req.body;
    if (!name || !owner) return res.json({ success: false, msg: "Room name required" });
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    await Room.create({ code, name, owner });
    res.json({ success: true, code, name });
  } catch { res.json({ success: false, msg: "Server error" }); }
});

// Join Room
app.post("/join-room", async (req, res) => {
  try {
    const { code } = req.body;
    const room = await Room.findOne({ code });
    if (!room) return res.json({ success: false, msg: "Invalid room code" });
    res.json({ success: true, room: { code: room.code, name: room.name } });
  } catch { res.json({ success: false, msg: "Server error" }); }
});

// Edit Message
app.post("/edit-message", authMiddleware, async (req, res) => {
  try {
    const { msgId, newMsg } = req.body;
    const msg = await Message.findById(msgId);
    if (!msg || msg.user !== req.user.username) return res.json({ success: false, msg: "Not allowed" });
    msg.msg = newMsg;
    msg.edited = true;
    await msg.save();
    res.json({ success: true });
  } catch { res.json({ success: false, msg: "Server error" }); }
});

// Delete Message
app.post("/delete-message", authMiddleware, async (req, res) => {
  try {
    const { msgId } = req.body;
    const msg = await Message.findById(msgId);
    if (!msg || msg.user !== req.user.username) return res.json({ success: false, msg: "Not allowed" });
    msg.deleted = true;
    msg.msg = "This message was deleted";
    await msg.save();
    res.json({ success: true });
  } catch { res.json({ success: false, msg: "Server error" }); }
});

app.get("/", (req, res) => res.sendFile(path.join(__dirname, "index.html")));
app.get("/dashboard", (req, res) => res.sendFile(path.join(__dirname, "dashboard.html")));
app.get("/rooms", (req, res) => res.sendFile(path.join(__dirname, "rooms.html")));
app.get("/chat", (req, res) => res.sendFile(path.join(__dirname, "chat.html")));
app.get("/settings", (req, res) => res.sendFile(path.join(__dirname, "settings.html")));


// Socket.io
const rooms = {};
const typingUsers = {};

io.on("connection", (socket) => {
  socket.on("join room", (data) => {
    if (socket.roomCode) socket.leave(socket.roomCode);
    socket.username = data.username;
    socket.roomCode = data.roomCode;
    socket.join(data.roomCode);
    if (!rooms[data.roomCode]) rooms[data.roomCode] = [];
    if (!rooms[data.roomCode].includes(data.username))
      rooms[data.roomCode].push(data.username);
    io.to(data.roomCode).emit("chat message", {
      user: "System", msg: `${data.username} joined the room 🎮`, system: true
    });
    io.to(data.roomCode).emit("user list", rooms[data.roomCode]);
  });

  socket.on("chat message", async (data) => {
    try {
      const saved = await Message.create({
        roomCode: socket.roomCode,
        user: data.user,
        msg: data.msg,
        disappearAt: data.disappearAfter ? new Date(Date.now() + data.disappearAfter * 1000) : null
      });
      const msgData = {
        _id: saved._id.toString(),
        user: data.user,
        msg: data.msg,
        system: false,
        edited: false,
        reactions: {},
        disappearAfter: data.disappearAfter || null
      };
      io.to(socket.roomCode).emit("chat message", msgData);
    } catch {
      io.to(socket.roomCode).emit("chat message", { user: data.user, msg: data.msg, system: false });
    }
  });

  socket.on("typing", (data) => {
    if (!typingUsers[data.roomCode]) typingUsers[data.roomCode] = new Set();
    typingUsers[data.roomCode].add(data.username);
    socket.to(data.roomCode).emit("typing", { users: [...typingUsers[data.roomCode]] });
  });

  socket.on("stop typing", (data) => {
    if (typingUsers[data.roomCode]) {
      typingUsers[data.roomCode].delete(data.username);
      socket.to(data.roomCode).emit("typing", { users: [...typingUsers[data.roomCode]] });
    }
  });

  socket.on("edit message", async (data) => {
    try {
      await Message.findByIdAndUpdate(data.msgId, { msg: data.newMsg, edited: true });
      io.to(socket.roomCode).emit("message edited", { msgId: data.msgId, newMsg: data.newMsg });
    } catch {}
  });

  socket.on("delete message", async (data) => {
    try {
      await Message.findByIdAndUpdate(data.msgId, { deleted: true, msg: "This message was deleted" });
      io.to(socket.roomCode).emit("message deleted", { msgId: data.msgId });
    } catch {}
  });

  socket.on("react message", async (data) => {
    try {
      const msg = await Message.findById(data.msgId);
      if (!msg) return;
      if (!msg.reactions[data.emoji]) msg.reactions[data.emoji] = [];
      const idx = msg.reactions[data.emoji].indexOf(data.username);
      if (idx > -1) msg.reactions[data.emoji].splice(idx, 1);
      else msg.reactions[data.emoji].push(data.username);
      msg.markModified("reactions");
      await msg.save();
      io.to(socket.roomCode).emit("reaction updated", { msgId: data.msgId, reactions: msg.reactions });
    } catch {}
  });

  socket.on("read receipt", async (data) => {
    try {
      await Message.findByIdAndUpdate(data.msgId, { $addToSet: { readBy: data.username } });
      io.to(socket.roomCode).emit("read receipt", { msgId: data.msgId, username: data.username });
    } catch {}
  });

  // WebRTC
  socket.on("start call", (data) => {
    io.to(data.roomCode).emit("call started", { userId: socket.id, username: data.username, type: data.type });
    socket.to(data.roomCode).emit("user joined call", { userId: socket.id, username: socket.username });
  });
  socket.on("webrtc offer", (data) => {
    io.to(data.to).emit("webrtc offer", { offer: data.offer, from: socket.id, username: socket.username });
  });
  socket.on("webrtc answer", (data) => {
    io.to(data.to).emit("webrtc answer", { answer: data.answer, from: socket.id });
  });
  socket.on("ice candidate", (data) => {
    io.to(data.to).emit("ice candidate", { candidate: data.candidate, from: socket.id });
  });
  socket.on("stop call", (data) => {
    socket.to(data.roomCode).emit("user left call", { userId: socket.id });
  });

  socket.on("disconnect", () => {
    if (socket.username && socket.roomCode) {
      if (rooms[socket.roomCode])
        rooms[socket.roomCode] = rooms[socket.roomCode].filter(u => u !== socket.username);
      if (typingUsers[socket.roomCode])
        typingUsers[socket.roomCode].delete(socket.username);
      io.to(socket.roomCode).emit("user list", rooms[socket.roomCode] || []);
      io.to(socket.roomCode).emit("chat message", {
        user: "System", msg: `${socket.username} left the room`, system: true
      });
      socket.to(socket.roomCode).emit("user left call", { userId: socket.id });
    }
  });
});

const PORT = process.env.PORT || 3000;
http.listen(PORT, "0.0.0.0", () => console.log("Server running on port " + PORT));
