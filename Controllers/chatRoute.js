const express = require("express");
const http = require("http"); // استيراد http
const socketIo = require("socket.io"); // استيراد socket.io
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const TokenMiddleware = require("../middleware/TokenMiddleware");
const UserChats = require("../Models/Chats");
const Admin = require("../Models/Admins");

const app = express();
const server = http.createServer(app); // إنشاء الخادم باستخدام http
const io = socketIo(server); // ربط socket.io مع الخادم

const router = express.Router();
// Middleware to set headers
const setHeadersMiddleware = (req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET, POST, PUT, DELETE, OPTIONS"
  );
  next();
};
// Apply middleware to the whole route
router.use(setHeadersMiddleware);


const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const chatFolder = `chatFiles/${req.body.chatID}`;
    const folderPath = path.join(__dirname, "public", chatFolder);
  
    if (!fs.existsSync(folderPath)) {
      fs.mkdirSync(folderPath, { recursive: true });
    }
    cb(null, folderPath);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = `${Date.now()}_${Math.round(Math.random() * 100)}`;
    cb(null, `${uniqueSuffix}${path.extname(file.originalname)}`);
  },
});

const upload = multer({ storage: storage });

// Middleware for parsing JSON
router.use(express.json());
router.use(express.urlencoded({ extended: true }));
//=======================================================================================
// إرسال الرسالة عبر Socket.IO
router.post("/sendMessage", TokenMiddleware, upload.single("file"), async (req, res) => {
  try {
    const { senderUserName, content } = req.body;
    console.log("Received request:", req.body);

    const admin = await Admin.findOne({ role: "admin" });
    if (!admin) {
      return res.status(404).json({ message: "المشرف غير موجود" });
    }

    const receiverUserName = admin.userName;
    console.log("Admin found:", receiverUserName);

    const newMessage = {
      content: content || null,
      file: req.file ? `/uploads/${req.file.filename}` : null,
      received: false,
      seen: false,
      timestamp: Date.now(),
    };
    console.log("New message created:", newMessage);

    let userChat = await UserChats.findOne({ userName: senderUserName });
    if (!userChat) {
      console.log("User chat found: null, creating new one.");
      userChat = new UserChats({ userName: senderUserName, adminUserName: receiverUserName, messages: [] });
    }

    console.log("Before pushing message:", userChat.messages);
    userChat.messages.push(newMessage);
    await userChat.save();
    console.log("Successfully saved in database:", userChat);

    io.to(receiverUserName).emit("receiveMessage", newMessage);
    io.to(senderUserName).emit("receiveMessage", newMessage);
    console.log("Message sent via Socket.IO");

    res.status(200).json({ message: "Message sent successfully", data: newMessage });

  } catch (error) {
    console.error("Error in sending message:", error);
    res.status(500).json({ message: "حدث خطأ في إرسال الرسالة" });
  }
});

//get message===============================================================================
router.get("/getMessages/:userName", TokenMiddleware, async (req, res) => {
  try {
    const { userName } = req.params;

    let userChat = await UserChats.findOne({ userName });

    if (!userChat) {
      return res.status(404).json({ message: "Chat not exixt" });
    }
    userChat.messages.forEach((msg) => {
      if (!msg.received || !msg.seen) {
        msg.received = true;
        msg.seen = true;
      }
    });
    await userChat.save();
    res.status(200).json({ message: "sucessful to get message", data: userChat.messages });

  } catch (error) {
    res.status(500).json({ message: "Error in get message" });
  }
});

module.exports = router;


  


