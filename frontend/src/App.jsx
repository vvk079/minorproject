import { useState } from "react";
import axios from "axios";
import "./App.css";

export default function App() {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);

  const [imgInput, setImgInput] = useState(null);
  const [imgGT, setImgGT] = useState(null);
  const [imgPred, setImgPred] = useState(null);
  const [imgDiff, setImgDiff] = useState(null);

  const [stats, setStats] = useState(null);
  const [meta, setMeta] = useState(null);

  // ---------- COLOR MAP ----------
  function colormap(v) {
    const r = Math.min(255, Math.max(0, 4 * (v - 0.75) * 255));
    const g = Math.min(255, Math.max(0, 4 * (v - 0.25) * 255));
    const b = Math.min(255, Math.max(0, 4 * (0.25 - v) * 255));
    return [r, g, b];
  }

  // ---------- GRID TO IMAGE ----------
  function gridToImage(grid) {
    const size = grid.length;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const img = ctx.createImageData(size, size);

    for (let i = 0; i < size; i++) {
      for (let j = 0; j < size; j++) {
        const val = parseFloat(grid[i][j]) || 0;
        const [r, g, b] = colormap(val);
        const idx = (i * size + j) * 4;
        img.data[idx] = r;
        img.data[idx + 1] = g;
        img.data[idx + 2] = b;
        img.data[idx + 3] = 255;
      }
    }

    ctx.putImageData(img, 0, 0);
    return canvas.toDataURL("image/png");
  }

  // ---------- STATISTICS ----------
  function calculateStats(gt, pred) {
    let mse = 0, mae = 0, maxError = 0, highErrorCount = 0;
    const size = gt.length;

    for (let i = 0; i < size; i++) {
      for (let j = 0; j < size; j++) {
        const g = gt[i][j];
        const p = pred[i][j];
        const diff = Math.abs(g - p);

        mse += diff * diff;
        mae += diff;

        if (diff > maxError) maxError = diff;
        if (diff > 0.1) highErrorCount++;
      }
    }

    mse /= size * size;
    mae /= size * size;

    return { mse, mae, maxError, highErrorCount };
  }

  // ---------- METADATA ----------
  function extractMetadata(rows) {
    if (!rows || !Array.isArray(rows)) {
      return {
        totalPackets: 0,
        uniqueSources: 0,
        uniqueDestinations: 0,
        avgPacketSize: 0,
      };
    }

    const srcSet = new Set();
    const dstSet = new Set();
    let totalLen = 0;
    let validRows = 0;

    rows.forEach((r) => {
      if (!r || Object.keys(r).length === 0) return;
      if (!r["Source IP"] && !r["Destination IP"]) return;

      validRows++;
      srcSet.add(r["Source IP"]);
      dstSet.add(r["Destination IP"]);
      totalLen += parseFloat(r["Length"]) || 0;
    });

    if (validRows === 0) {
      return {
        totalPackets: 0,
        uniqueSources: 0,
        uniqueDestinations: 0,
        avgPacketSize: 0,
      };
    }

    return {
      totalPackets: validRows,
      uniqueSources: srcSet.size,
      uniqueDestinations: dstSet.size,
      avgPacketSize: (totalLen / validRows).toFixed(2),
    };
  }

  // ---------- DIFFERENCE GRID ----------
  function gridDifference(gt, pred) {
    const size = gt.length;
    const diff = Array.from({ length: size }, () => Array(size).fill(0));

    for (let i = 0; i < size; i++)
      for (let j = 0; j < size; j++)
        diff[i][j] = Math.abs(gt[i][j] - pred[i][j]);

    return diff;
  }

  // ---------- UPLOAD ----------
  async function uploadFile() {
    if (!file) return alert("Please upload a CSV file!");

    setLoading(true);
    const form = new FormData();
    form.append("file", file);

    const res = await axios.post("http://localhost:5000/upload", form);
    const { input, gt, pred, rows } = res.data;

    setMeta(extractMetadata(rows));
    setImgInput(gridToImage(input));
    setImgGT(gridToImage(gt));
    setImgPred(gridToImage(pred));

    const diff = gridDifference(gt, pred);
    setImgDiff(gridToImage(diff));

    setStats(calculateStats(gt, pred));
    setLoading(false);
  }

  return (
    <div className="container">
      <h1>🔥 AI Network Heatmap Analyzer</h1>
      <p className="subtitle">
        Automatically visualizes & compares network traffic patterns using ML predictions.
      </p>

      <div className="upload-box">
        <input type="file" onChange={(e) => setFile(e.target.files[0])} />
        <button onClick={uploadFile}>Upload & Generate</button>
      </div>

      {loading && <p className="loading">Processing...</p>}

      {meta && (
        <div className="meta-card">
          <h2>📡 Network Info</h2>
          <p>Total Packets: {meta.totalPackets}</p>
          <p>Unique Source Nodes: {meta.uniqueSources}</p>
          <p>Unique Destination Nodes: {meta.uniqueDestinations}</p>
          <p>Average Packet Size: {meta.avgPacketSize} bytes</p>
        </div>
      )}

      {stats && (
        <div className="stats-card">
          <h2>📊 Prediction Accuracy</h2>
          <p>MSE: {stats.mse.toFixed(6)}</p>
          <p>MAE: {stats.mae.toFixed(6)}</p>
          <p>Max Error: {stats.maxError.toFixed(6)}</p>
          <p>High Error Pixels (&gt; 0.1): {stats.highErrorCount}</p>
        </div>
      )}

      <div className="grid4">
        <div className="card">
          <h2>📥 Input Heatmap</h2>
          {imgInput && <img src={imgInput} />}
          <p className="scale-text">Scale: 0 → 1</p>
        </div>

        <div className="card">
          <h2>🎯 Ground Truth</h2>
          {imgGT && <img src={imgGT} />}
          <p className="scale-text">Scale: 0 → 1</p>
        </div>

        <div className="card">
          <h2>🤖 Prediction</h2>
          {imgPred && <img src={imgPred} />}
          <p className="scale-text">Scale: 0 → 1</p>
        </div>

        <div className="card">
          <h2>⚠️ Error Map</h2>
          {imgDiff && <img src={imgDiff} />}
          <p className="scale-text">Error Range: 0 → 1</p>
        </div>
      </div>

      {/* COLOR LEGEND */}
      <div className="legend-box">
        <h3>🎨 Color Scale</h3>

        <div className="legend-bar"></div>

        <div className="legend-labels">
          <span>Low (0)</span>
          <span>Medium</span>
          <span>High (1)</span>
        </div>

        <p className="legend-info">
          • <b>Blue</b> → Low activity/low packet flow  
          • <b>Green</b> → Moderate flow  
          • <b>Yellow</b> → High activity  
          • <b>Red</b> → Extreme hotspot  
        </p>
      </div>

      <div className="summary-box">
        <h2>📝 Heatmap Summary</h2>
        <p>
          This heatmap visualizes network traffic intensity across nodes.
          Brighter regions represent heavier packet movement.  
          The error map highlights where the model prediction deviates from the ground truth.
          Red regions show incorrect predictions, yellow shows medium error, and green indicates close matches.
        </p>
      </div>
      {stats && meta && (
  <div className="insight-box">
    <h2>🔍 AI Network Insights</h2>

    <p>
      Based on the uploaded packet data and heatmap predictions,
      here are key insights generated by the AI model:
    </p>

    <ul>
      <li>
        <b>🚦 Traffic Congestion Prediction:</b><br />
        Model identifies areas where packet density is extremely high.
        If your heatmap shows <span class="red-text">red zones</span>, 
        it means certain IP nodes are overloaded and may cause congestion.
      </li>

      <li>
        <b>🛡 Cybersecurity Threat Indicators:</b><br />
        Sudden spike patterns or isolated bright spots can be early signs 
        of malicious behavior (DDoS-like spikes, unusual traffic bursts).
      </li>

      <li>
        <b>⚙ Network Optimization Suggestions:</b><br />
        Nodes with consistently high load should be distributed or 
        re-routed. If multiple adjacent cells are bright, 
        it indicates a cluster that may require balancing.
      </li>

      <li>
        <b>📉 Prediction Error Analysis:</b><br />
        High error in the error-map (yellow/red cells) means the model
        struggled to predict certain traffic patterns.
        These regions may represent <i>unpredictable / noisy</i> traffic.
      </li>

      <li>
        <b>📈 Overall Traffic Characteristics:</b><br />
        Total Packets: {meta.totalPackets}<br />
        Active Nodes: {meta.uniqueSources + meta.uniqueDestinations}<br />
        Network Load: {meta.avgPacketSize} bytes avg packet size
      </li>
    </ul>
  </div>
)}

    </div>
  );
}

