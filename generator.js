/**
 * にゃーーーんとパズル 自動ステージ生成スクリプト (Node.js)
 * 使い方: node generator.js
 * 実行すると逆算（自己回避ウォーク）で必ず解けるステージを生成し、
 * 新しいJSONをコンソール出力します（--append を付けると levels.json に追記）。
 */
const fs = require("fs");
const path = require("path");

const DIRS = [
  { name: "up", dx: 0, dy: -1 },
  { name: "down", dx: 0, dy: 1 },
  { name: "left", dx: -1, dy: 0 },
  { name: "right", dx: 1, dy: 0 },
];

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function generateSolvableLevel({ id, name, cols = 5, rows = 5, targetRatio = 0.72, difficulty = 2 }) {
  const targetLen = Math.max(4, Math.floor(cols * rows * targetRatio));

  for (let attempt = 0; attempt < 200; attempt++) {
    const start = {
      x: Math.floor(Math.random() * cols),
      y: Math.floor(Math.random() * rows),
    };
    const visited = new Set([`${start.x},${start.y}`]);
    const walk = [start];
    const moves = [];

    function dfs(cx, cy) {
      if (walk.length === targetLen) return true;
      for (const d of shuffle(DIRS)) {
        const nx = cx + d.dx;
        const ny = cy + d.dy;
        const key = `${nx},${ny}`;
        if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
        if (visited.has(key)) continue;
        visited.add(key);
        walk.push({ x: nx, y: ny });
        moves.push(d.name);
        if (dfs(nx, ny)) return true;
        walk.pop();
        moves.pop();
        visited.delete(key);
      }
      return false;
    }

    if (dfs(start.x, start.y)) {
      const walls = [];
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          if (!visited.has(`${x},${y}`)) {
            walls.push({ x, y });
          }
        }
      }
      const goal = walk[walk.length - 1];
      return {
        id,
        name,
        difficulty,
        size: { cols, rows },
        head: { x: start.x, y: start.y, dir: moves[0] || "right" },
        goal: { x: goal.x, y: goal.y },
        walls,
        fillAllWalkable: true,
        parMoves: moves.length,
        solutionHint: moves,
      };
    }
  }
  throw new Error("指定条件でステージを生成できませんでした。");
}

// CLI実行
const newLevel = generateSolvableLevel({
  id: `stage-gen-${Date.now()}`,
  name: "自動生成ステージ",
  cols: 5,
  rows: 5,
  targetRatio: 0.76,
  difficulty: 3,
});

if (process.argv.includes("--append")) {
  const levelsPath = path.join(__dirname, "levels.json");
  const data = JSON.parse(fs.readFileSync(levelsPath, "utf8"));
  newLevel.id = `stage-${String(data.levels.length + 1).padStart(3, "0")}`;
  data.levels.push(newLevel);
  fs.writeFileSync(levelsPath, JSON.stringify(data, null, 2), "utf8");
  console.log(`levels.json に追加しました: ${newLevel.id} (${newLevel.parMoves}手)`);
} else {
  console.log(JSON.stringify(newLevel, null, 2));
}
