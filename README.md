# にゃーーーんとパズル

グリッド盤面上でネコをぐーんと伸ばし、**空きマスをすべて埋めながらお皿（ゴール）まで届ける**ブラウザパズルゲームです。

## ファイル構成

- `index.html` — 画面構成・モーダルUI
- `style.css` — デザイン・レスポンシブレイアウト
- `game.js` — Canvas描画・ドラッグ操作・クリア判定
- `levels.json` — 全10ステージのデータ（`solutionHint` 付き・全問クリア検証済み）
- `generator.js` — Node.js 用の逆算（自己回避ウォーク）ステージ自動生成スクリプト

## ローカルで遊ぶ

`levels.json` を `fetch` で読み込むため、簡易HTTPサーバーで開いてください。

```bash
# Pythonの場合
python3 -m http.server 8000
# または VS Code の Live Preview / Live Server 拡張機能
```

ブラウザで `http://localhost:8000` を開くと遊べます。

## GitHub Pages で公開する手順

1. GitHub で新しいリポジトリを作成し、このフォルダの中身をすべてアップロード（push）します。
2. リポジトリの **Settings > Pages** を開きます。
3. **Source** を `Deploy from a branch`、**Branch** を `main` / `/ (root)` に設定して **Save** します。
4. 数十秒〜1分ほどで公開URL（`https://<ユーザー名>.github.io/<リポジトリ名>/`）が発行されます。

## ステージを自動生成して追加する

Node.js が入っていれば、以下のコマンドで「必ず解けるステージ」を `levels.json` に自動追加できます。

```bash
node generator.js --append
```
