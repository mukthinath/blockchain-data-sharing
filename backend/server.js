const express = require("express");
const multer = require("multer");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 5000;

const uploadFolder = path.join(__dirname, "uploads");
const databaseFile = path.join(__dirname, "documents.json");
const historyFile = path.join(__dirname, "access-history.json");
const frontendFolder = path.resolve(__dirname, "..", "frontend");
const ethersBundlePath = path.resolve(
  __dirname,
  "..",
  "node_modules",
  "ethers",
  "dist",
  "ethers.umd.min.js"
);

if (!fs.existsSync(uploadFolder)) {
  fs.mkdirSync(uploadFolder, { recursive: true });
}
if (!fs.existsSync(databaseFile)) {
  fs.writeFileSync(databaseFile, JSON.stringify([], null, 2));
}
if (!fs.existsSync(historyFile)) {
  fs.writeFileSync(historyFile, JSON.stringify([], null, 2));
}

function readJsonArray(filePath) {
  try {
    const raw = fs.readFileSync(filePath, "utf8").trim();
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error(`Failed to read ${filePath}:`, err.message);
    return [];
  }
}

function writeJsonArray(filePath, arr) {
  fs.writeFileSync(filePath, JSON.stringify(arr, null, 2), "utf8");
}

function computeFileSha256(filePath) {
  const hash = crypto.createHash("sha256");
  const data = fs.readFileSync(filePath);
  hash.update(data);
  return hash.digest("hex");
}

app.use(cors());
app.use(express.json({ limit: "2mb" }));

// Serve local Ethers.js UMD bundle so demo works 100% offline
app.get("/vendor/ethers.umd.min.js", (req, res) => {
  if (!fs.existsSync(ethersBundlePath)) {
    return res.status(404).send("Local ethers.umd.min.js not found.");
  }
  res.sendFile(ethersBundlePath);
});

// Serve raw uploads (kept for backward compatibility)
app.use("/uploads", express.static(uploadFolder));

// Serve the frontend directly on http://localhost:5000/
if (fs.existsSync(frontendFolder)) {
  app.use(express.static(frontendFolder));
}

const upload = multer({
  dest: uploadFolder,
  limits: { fileSize: 100 * 1024 * 1024 }, // 100 MB
});

app.get("/health", (req, res) => {
  res.json({
    ok: true,
    service: "Blockchain Document Sharing Backend",
    timestamp: new Date().toISOString(),
    documentsCount: readJsonArray(databaseFile).length,
    historyCount: readJsonArray(historyFile).length,
  });
});

// Upload a document to off-chain shared storage
app.post("/upload", upload.single("document"), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "No document uploaded." });
    }

    const sha256 = computeFileSha256(req.file.path);
    const documents = readJsonArray(databaseFile);

    const documentInfo = {
      originalName: req.file.originalname,
      storedName: req.file.filename,
      size: req.file.size,
      mimeType: req.file.mimetype || "application/octet-stream",
      sha256,
      uploadDate: new Date().toISOString(),
      downloadPath: "/download/" + encodeURIComponent(req.file.filename),
      rawPath: "/uploads/" + encodeURIComponent(req.file.filename),
    };

    documents.push(documentInfo);
    writeJsonArray(databaseFile, documents);

    res.json({
      message: "Document uploaded successfully",
      file: documentInfo,
    });
  } catch (error) {
    console.error("Upload error:", error);
    res.status(500).json({ message: "Error saving document information." });
  }
});

// List uploaded documents (newest first)
app.get("/documents", (req, res) => {
  try {
    const documents = readJsonArray(databaseFile);
    res.json(documents.slice().reverse());
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Could not retrieve documents." });
  }
});

// Lookup latest metadata for a document by original name
app.get("/document/:name", (req, res) => {
  try {
    const documentName = req.params.name;
    const documents = readJsonArray(databaseFile);

    let matched = null;
    for (let i = documents.length - 1; i >= 0; i--) {
      if (documents[i].originalName === documentName) {
        matched = documents[i];
        break;
      }
    }

    if (!matched) {
      return res.status(404).json({
        message: "Document not found in shared storage.",
      });
    }

    res.json(matched);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Could not find document." });
  }
});

// Download stored file with its original filename preserved
app.get("/download/:storedName", (req, res) => {
  try {
    const safeStoredName = path.basename(req.params.storedName);
    const filePath = path.join(uploadFolder, safeStoredName);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ message: "Stored file missing on disk." });
    }

    const documents = readJsonArray(databaseFile);
    const meta = documents.find((d) => d.storedName === safeStoredName);
    const downloadName = meta ? meta.originalName : safeStoredName;

    res.download(filePath, downloadName);
  } catch (error) {
    console.error("Download error:", error);
    res.status(500).json({ message: "Could not download document." });
  }
});

// Save access history audit entry
app.post("/access-history", (req, res) => {
  try {
    const history = readJsonArray(historyFile);

    const historyEntry = {
      timestamp: new Date().toISOString(),
      company: String(req.body.company || "Unknown"),
      documentName: String(req.body.documentName || "-"),
      action: String(req.body.action || "EVENT"),
      result: String(req.body.result || "-"),
      walletAddress: String(req.body.walletAddress || "-"),
      txHash: req.body.txHash ? String(req.body.txHash) : "",
    };

    history.push(historyEntry);
    writeJsonArray(historyFile, history);

    res.json({
      message: "Access history saved successfully",
      entry: historyEntry,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Error saving access history." });
  }
});

// Retrieve access history (newest first)
app.get("/access-history", (req, res) => {
  try {
    const history = readJsonArray(historyFile);
    res.json(history.slice().reverse());
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Could not retrieve access history." });
  }
});

// Error handler (including Multer file-size errors)
app.use((err, req, res, next) => {
  if (err && err.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({ message: "File too large (max 100 MB)." });
  }
  console.error("Unhandled server error:", err);
  res.status(500).json({ message: err?.message || "Internal server error." });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("==================================================");
  console.log(`Backend & Frontend running at: http://localhost:${PORT}`);
  console.log(`Uploads directory:             ${uploadFolder}`);
  console.log(`Frontend directory:            ${frontendFolder}`);
  console.log("==================================================");
});
