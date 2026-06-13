import express from "express";
import path from "path";
import fs from "fs";
import multer from "multer";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";

// Initialize Gemini SDK with telemetry header
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

const app = express();
const PORT = 3000;

// Ensure uploads directory exists
const UPLOAD_DIR = path.join(process.cwd(), "uploads");
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// Set up JSON body parser with increased limit for any inline operations
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// Configure Multer for secure and fast storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const randomId = Math.random().toString(36).substring(2, 10);
    const ext = path.extname(file.originalname);
    // Sanitize and create safe filename
    const safeName = `${randomId}-${Date.now()}${ext}`;
    cb(null, safeName);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 100 * 1024 * 1024, // 100MB limit for fast transfers
  },
});

// Helper for generating short sharing code
function generateShortId(): string {
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let result = "";
  for (let i = 0; i < 8; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

// API Routes

// 1. Health check
app.get("/api/health", (req, res) => {
  res.json({ status: "healthy", timestamp: new Date().toISOString() });
});

// 2. File Upload Route (wrapped securely to return clean JSON on any error)
app.post("/api/upload", (req, res, next) => {
  upload.single("file")(req, res, (err: any) => {
    if (err) {
      console.error("Multer parse error inside endpoint:", err);
      return res.status(400).json({ 
        error: `Upload parsing failed: ${err.message || err.toString()}` 
      });
    }
    next();
  });
}, (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    const { ownerId, ownerEmail } = req.body;
    if (!ownerId || !ownerEmail) {
      return res.status(400).json({ error: "Authentication fields ownerId and ownerEmail are required." });
    }

    const shortId = generateShortId();
    const fileName = req.file.originalname;
    const fileSize = req.file.size;
    const isApk = fileName.toLowerCase().endsWith(".apk");
    
    // Explicitly enforce MIME type for APK is application/vnd.android.package-archive
    let mimeType = req.file.mimetype;
    if (isApk) {
      mimeType = "application/vnd.android.package-archive";
    }

    const metadata = {
      id: shortId,
      fileName,
      fileSize,
      mimeType,
      filePath: req.file.filename,
      ownerId,
      ownerEmail,
      isApk,
      createdAt: new Date().toISOString(),
      downloadCount: 0,
      aiSummary: "",
    };

    // Store metadata locally on the server for speed and offline resilience
    const metadataPath = path.join(UPLOAD_DIR, `${shortId}.json`);
    fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2));

    return res.status(200).json({
      success: true,
      file: metadata,
    });
  } catch (error: any) {
    console.error("Upload handler error:", error);
    return res.status(500).json({ error: error?.message || "Internal storage error" });
  }
});

// 3. Direct Download Route
app.get("/api/download/:id", (req, res) => {
  try {
    const { id } = req.params;
    const metadataPath = path.join(UPLOAD_DIR, `${id}.json`);

    if (!fs.existsSync(metadataPath)) {
      return res.status(404).json({ error: "Shareable link not found or expired." });
    }

    const metadata = JSON.parse(fs.readFileSync(metadataPath, "utf-8"));
    const filePath = path.join(UPLOAD_DIR, metadata.filePath);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: "Binary file not found on disk." });
    }

    // Increment download count locally
    metadata.downloadCount += 1;
    fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2));

    // Support direct installation or inline preview
    res.setHeader("Content-Description", "File Transfer");
    
    if (metadata.isApk) {
      res.setHeader("Content-Type", "application/vnd.android.package-archive");
    } else {
      res.setHeader("Content-Type", metadata.mimeType);
    }

    // Force download download attachment style so it prompts save/installation directly
    res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(metadata.fileName)}"`);
    res.setHeader("Content-Length", metadata.fileSize);
    res.setHeader("Pragma", "public");
    res.setHeader("Cache-Control", "must-revalidate, post-check=0, pre-check=0");

    const fileStream = fs.createReadStream(filePath);
    fileStream.pipe(res);
  } catch (error: any) {
    console.error("Download error:", error);
    return res.status(500).json({ error: "Download streaming failed." });
  }
});

// 4. Server-side Gemini High-Thinking Analyzer
app.post("/api/gemini/analyze", async (req, res) => {
  try {
    const { id, prompt } = req.body;
    if (!id || !prompt) {
      return res.status(400).json({ error: "File ID and question/prompt are required." });
    }

    const metadataPath = path.join(UPLOAD_DIR, `${id}.json`);
    if (!fs.existsSync(metadataPath)) {
      return res.status(404).json({ error: "File not found" });
    }

    const metadata = JSON.parse(fs.readFileSync(metadataPath, "utf-8"));
    const filePath = path.join(UPLOAD_DIR, metadata.filePath);

    // Build context about the file type and details
    let fileDetails = `
=== File Metadata ===
Name: ${metadata.fileName}
Size: ${(metadata.fileSize / (1024 * 1024)).toFixed(2)} MB
Type: ${metadata.mimeType}
Short ID: ${metadata.id}
Is APK: ${metadata.isApk}
Uploaded: ${metadata.createdAt}
`;

    // Add multimodal parsing for files that are images
    const isImage = metadata.mimeType.startsWith("image/");
    const contents: any[] = [];

    if (isImage && fs.existsSync(filePath)) {
      const bitmap = fs.readFileSync(filePath);
      const base64Data = Buffer.from(bitmap).toString("base64");
      contents.push({
        inlineData: {
          mimeType: metadata.mimeType,
          data: base64Data,
        }
      });
    }

    const finalPrompt = `
You are an advanced File Analyzer AI. You have been provided with metadata and optionally the raw content of an uploaded file.
Please answer the user's question about this file.

${fileDetails}

User Question: "${prompt}"

Be informative, professional, and clear. If it is an APK, explain how they can securely install it on Android, reminding them about enabling "Unknown Sources" or tapping the downloaded file, giving step-by-step guidance! If it is an image, describe it accurately.
`;

    contents.push({ text: finalPrompt });

    // Call Gemini with thinking level HIGH
    const response = await ai.models.generateContent({
      model: "gemini-3.1-pro-preview",
      contents,
      config: {
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.HIGH,
        }
      }
    });

    res.json({
      success: true,
      text: response.text,
    });
  } catch (error: any) {
    console.error("Gemini analysis error:", error);
    res.status(500).json({ error: error?.message || "Failed to analyze file with Gemini." });
  }
});

// 5. Global API Error Handler
app.use("/api", (err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error("Express API error caught globally:", err);
  res.status(err.status || err.statusCode || 500).json({
    error: err.message || "An internal API error occurred."
  });
});

// Vite & Static file handling
async function start() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server is running at http://0.0.0.0:${PORT}`);
  });
}

start().catch(err => {
  console.error("Failed to start server:", err);
});
