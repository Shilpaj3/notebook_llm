const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const cors = require("cors");
const bodyParser = require("body-parser");
const pdfParse = require("pdf-parse");

const app = express();
app.use(cors());
app.use(bodyParser.json());

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, "uploads")),
  filename: (req, file, cb) => cb(null, Date.now() + "-" + file.originalname),
});
const upload = multer({ storage });

// Store last uploaded PDF text in memory
let lastPdfText = "";

// Extract PDF text
async function extractTextFromPdf(file) {
  const dataBuffer = fs.readFileSync(file.path);
  const pdfData = await pdfParse(dataBuffer);
  lastPdfText = pdfData.text.replace(/\s+/g, " "); // normalize spaces
  return lastPdfText;
}

// Simple summary: first 30%
function generateSummary(text) {
  if (!text) return "No text extracted from PDF.";
  return text.slice(0, Math.floor(text.length * 0.3)) + "...";
}

// Smart fallback Q&A: match keywords in PDF text
function answerQuestion(question) {
  if (!lastPdfText) return "No PDF uploaded yet.";

  const questionWords = question
    .toLowerCase()
    .replace(/[^\w\s]/gi, "")
    .split(/\s+/)
    .filter((w) => w.length > 2); // ignore tiny words

  const sentences = lastPdfText
    .split(/[.?!\n]/)
    .map((s) => s.trim())
    .filter((s) => s);

  // Find sentence containing most keywords
  let bestMatch = "";
  let maxMatches = 0;

  for (const s of sentences) {
    let count = 0;
    const lowerS = s.toLowerCase();
    questionWords.forEach((w) => {
      if (lowerS.includes(w)) count++;
    });
    if (count > maxMatches) {
      maxMatches = count;
      bestMatch = s;
    }
  }

  return maxMatches > 0
    ? bestMatch
    : "Sorry, I could not find the answer in the PDF.";
}

// Route: upload PDF or ask question
app.post("/api/chat", upload.single("file"), async (req, res) => {
  try {
    if (req.file) {
      const text = await extractTextFromPdf(req.file);
      const summary = generateSummary(text);
      return res.json({ reply: summary });
    }

    const { question } = req.body;
    if (question) {
      const answer = answerQuestion(question);
      return res.json({ reply: answer });
    }

    res.json({ reply: "No input provided." });
  } catch (err) {
    console.error("Error:", err);
    res.status(500).json({ reply: "Error processing request." });
  }
});

// Serve React frontend
app.use(express.static(path.join(__dirname, "build")));
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "build", "index.html"));
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Backend running on port ${PORT}`));
