const express = require("express");
const multer = require("multer");
const cors = require("cors");
const fs = require("fs");
const { parse } = require("csv-parse/sync");
const ort = require("onnxruntime-node");

const app = express();
app.use(cors());
const upload = multer({ dest: "uploads/" });

// ----- LOAD MAPPING -----
const mapping = JSON.parse(fs.readFileSync("node_mapping.json"));
const GRID = mapping.grid;
const NODES = mapping.nodes;

const nodeToIdx = {};
NODES.forEach((n, i) => (nodeToIdx[n] = i));

// ----- LOAD MODEL ONE TIME -----
let session = null;
(async () => {
  console.log("⏳ Loading model...");
  session = await ort.InferenceSession.create("model.onnx");
  console.log("✅ Model loaded!");
})();

// ----- MAKE INPUT GRID -----
function buildGrid(rows) {
  const grid = Array.from({ length: GRID }, () => Array(GRID).fill(0));

  rows.forEach(r => {
    const src = r["Source IP"];
    const dst = r["Destination IP"];
    const val = parseFloat(r["Length"]) || 0;

    if (nodeToIdx[src] !== undefined) {
      const idx = nodeToIdx[src];
      grid[Math.floor(idx / GRID)][idx % GRID] += val;
    }
    if (nodeToIdx[dst] !== undefined) {
      const idx = nodeToIdx[dst];
      grid[Math.floor(idx / GRID)][idx % GRID] += val * 0.5;
    }
  });

  return grid;
}

// ----- NORMALIZE -----
function normalize(grid) {
  const flat = grid.flat();
  const min = Math.min(...flat);
  const max = Math.max(...flat);
  return grid.map(row =>
    row.map(v => (max === min ? 0 : (v - min) / (max - min)))
  );
}

// ----- RUN MODEL -----
async function runModel(grid) {
  const flat = Float32Array.from(grid.flat());
  const tensor = new ort.Tensor("float32", flat, [1, 1, GRID, GRID]);

  const output = await session.run({ input: tensor });
  const data = output.output.data;

  const result = [];
  for (let i = 0; i < GRID; i++)
    result.push(data.slice(i * GRID, (i + 1) * GRID));

  return result;
}

// ----- API -----
app.post("/upload", upload.single("file"), async (req, res) => {
  try {
    const csv = fs.readFileSync(req.file.path, "utf8");
    const rows = parse(csv, { columns: true });

    const input = buildGrid(rows);
    const gt = normalize(input);
    const pred = await runModel(gt);

    fs.unlinkSync(req.file.path);

    return res.json({ input, gt, pred, rows });
 // ⭐⭐ YEH LINE FIXED ⭐⭐

  } catch (err) {
    console.error("❌ ERROR:", err);
    return res.status(500).json({ error: err.toString() });
  }
});

// ----- START -----
app.listen(5000, () => console.log("🔥 Backend running at http://localhost:5000"));
