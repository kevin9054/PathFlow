# PathFlow
Topology-Aware Priority Ordering for Multi-Agent Pathfinding and Congestion Analysis

**同一張地圖，讓誰先規劃，整隊才能更快通過？** 本專案用 C++17 實作預約式多代理人路徑搜尋，以 Python 進行配對實驗，並提供可編輯地圖、逐步回放的離線模擬器。

[兩頁研究摘要](docs/PathFlow-summary.pdf) · [完整研究報告](docs/PathFlow-report.pdf) · [互動模擬器](PathFlow.html) · [示範影片](docs/PathFlow-demo.mp4) · [原始數據](results/trials.csv) · [資料字典](docs/data.md)

## 一分鐘重現一個反例

1. 在 GitHub 打開 [PathFlow.html](PathFlow.html)，使用 **Download raw file** 下載，再用 Chrome 或 Edge 開啟。單檔已包含程式和範例，無須安裝或啟動伺服器。
2. 選「單側避車格」。左側按編號規劃，右側讓離岔路較遠者優先。逐步播放，看哪一位 NPC 能先讓路。
3. 切到「研究結果」，分別載入迷宮情境 03、07。兩張圖相同，起終點不同，成功的策略卻相反。
4. 把上限從 256 改成 512。情境 03 的固定順序要 263 步，情境 07 的岔路優先要 397 步。兩者都能找到解。

![同一張迷宮中兩種排序的等待熱圖](results/wait.svg)

上圖是情境 07、100 人、512 步上限。兩側等待最多的格子都是 (28, 26)。固定順序累計 677 個等待步，岔路優先為 3,135 步。深色牆壁不通行，色階代表每格累積停等步數。

## 結果與適用範圍

| 排序策略 | 256 步內成功 / 500 | 觸頂案例改試 512 步後 / 500 | 平均額外步數 | 平均完工步數 |
|---|---:|---:|---:|---:|
| 固定順序 | 492 | 495 | 0.946 | 68.07 |
| 隨機，種子 42 | 491 | 495 | 0.936 | 67.63 |
| 短程優先 | 479 | 494 | 1.318 | 72.00 |
| 長程優先 | 492 | 492 | 0.709 | 64.25 |
| 岔路遠者優先 | 491 | 495 | 0.989 | 68.58 |

- 五種主要策略在同一批 500 例中逐對比較。成本只比較 256 步內五者都成功的 467 例。各案例等權。長程優先的每人平均延遲比固定順序低約 25.1%。
- 42 組自製走廊全部可解。岔路遠者優先通過 38 組，固定順序通過 19 組。公開資料上，兩者相差 −0.2 個百分點，按情境分群重抽的 95% 區間約為 −1.0 至 +0.6 個百分點。沒有足夠證據支持岔路優先能普遍提升成功率。
- 5 張公開地圖 × 20 份情境 × 5 種人數形成 500 例。共執行 2,500 次主要比較、2,500 次消融和 2,000 次額外亂數試跑。7,000 次之中，6,846 次成功，97 次受現有預約阻擋，57 次碰到上限。[這 57 次](results/horizon512.csv) 以 512 步複驗後全部成功。
- 優先規劃不保證最佳解或有解必能找到。四向等成本、同步移動、允許等待和跟隨，禁止同格與相向交換。抵達當步仍佔格，下一步移除。無法直接推廣到角色會駐守終點的任務。

![規模、等待與完工時間對照](results/scaling.svg)

## 編譯與檢查

C++ 端不需第三方函式庫。使用支援 C++17 的編譯器、CMake 3.16 以上及 Python 3.10 以上。Windows 可在裝有 Visual Studio C++ 工具的 PowerShell 使用下列指令。

```powershell
git clone https://github.com/kevin9054/PathFlow.git
Set-Location PathFlow
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --config Release --parallel
ctest --test-dir build -C Release --output-on-failure
$solver = (Get-ChildItem -Path build -Recurse -Filter pathflow.exe | Select-Object -First 1).FullName
& $solver --map examples/bay.map --scenario examples/bay.scen --agents 2 --strategy topology --replay bay-result.json
```

Linux 或 macOS 可在專案根目錄執行以下命令。

```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --parallel
ctest --test-dir build --output-on-failure
./build/pathflow --map examples/bay.map --scenario examples/bay.scen --agents 2 --strategy topology --replay bay-result.json
```

以上範例應回傳 `status=ok`、`makespan=7`、`soc=11`。改用 `--strategy fixed` 應回傳 `status=reservation`。規劃失敗是有效的試驗結果，只有非法輸入、輸出錯誤或無效解才回傳非零結束碼。打開互動頁可匯入產生的 JSON，在同一地圖重算。網頁編號從 1 開始，檔案索引從 0 開始。

## 完整重現

建議在 Python 虛擬環境執行。Windows 可把下方的 `python3` 換成 `python`，將 `build/pathflow` 換成 `$solver`。重跑請使用新的輸出資料夾，避免覆蓋已保存的量測。

```bash
python3 -m pip install -r experiments/requirements.txt
python3 tests/corridor.py build/pathflow corridor-check.csv
python3 experiments/benchmark.py --binary build/pathflow --smoke --out scratch/smoke
python3 experiments/benchmark.py --binary build/pathflow --out reproduction
python3 experiments/analyze.py reproduction
python3 experiments/horizon.py --binary build/pathflow --out reproduction
python3 experiments/sensitivity.py reproduction
python3 experiments/retry.py reproduction
python3 experiments/heatmap.py --binary build/pathflow --out reproduction
```

初次執行 benchmark 會自動下載 Moving AI 的官方地圖和 random 情境 ZIP 並核對 SHA-256。也可先將這兩份 ZIP 放入 `.cache/`。快速試跑只做 56 次，正式分析腳本要求完整 7,000 筆。不同主機的計時會有落差，建議先核對 `cases.csv` 的逐案成敗，再比較耗時。

### 其他測試與文件

使用 Node.js 18 以上執行跨語言測試。頁面測試與文件列印另需 Python Playwright、Chromium 和繁體中文字型，例如 Noto Sans CJK TC。可透過環境變數 `CHROMIUM` 指定已安裝的 Chromium 執行檔。示範影片另需含 libx264 的 FFmpeg。

```bash
node tests/parity.js build/pathflow
python3 -m pip install playwright
python3 -m playwright install chromium
python3 tests/ui.py PathFlow.html
```

- `python3 experiments/web_data.py` 從已準備好的地圖快取和量測摘要產生兩個互動案例。`python3 experiments/bundle.py` 將 web 內容合成單一 HTML。
- `python3 experiments/print_report.py` 以 docs/report.html 和 results 內的圖表列印報告及前兩頁摘要。`python3 experiments/demo.py` 從模擬器逐步擷取畫面、合成附字幕影片。這些指令會重建對應的成品，應先保留原版本。
- 頁面內的研究文字與報告解讀對應本次封存資料。更改實驗規格後應重新檢視文字，不能只替換數據。

## 專案導覽

| 位置 | 功能 |
|---|---|
| [grid.cpp](src/grid.cpp) | Moving AI 格網與情境讀取、多源 BFS |
| [planner.cpp](src/planner.cpp) | A*、時空搜尋、預約表、固定與隨機排序、特徵組合 |
| [metrics.cpp](src/metrics.cpp) | 獨立路徑驗證、衝突計數、等待與延遲 |
| [tests](tests) | 500 張隨機圖的 BFS 對照、42 組雙人聯合搜尋、77 組跨語言比對及瀏覽器操作 |
| [experiments](experiments) | 下載、試跑、配對分析、時間上限檢驗、圖表與成品產製 |
| [results](results) | 原始 CSV、隨機種子、配對表、敏感度與消融結果 |
| [web](web) | HTML、Canvas、JavaScript 互動模擬器 |
| [研究紀錄](docs/research-log.md) | 設計選擇、反例、測試方式與尚未回答的問題 |

## 資料來源與工具揭露

本專案使用 Nathan Sturtevant 的 [Moving AI Lab MAPF Benchmarks](https://www.movingai.com/benchmarks/mapf.html)，依 [ODC-By 1.0](https://opendatacommons.org/licenses/by/1-0/) 標註來源，詳見 [資料說明](docs/data.md)。主要文獻為 [Stern et al. 2019](https://arxiv.org/abs/1906.08291)、[Silver 2005](https://www.davidsilver.uk/wp-content/uploads/2020/03/coop-path-AIIDE.pdf)、[Zhang et al. 2022](https://ojs.aaai.org/index.php/SOCS/article/view/21769) 和 [Li et al. 2020](https://jiaoyangli.me/files/2020-ICAPS.pdf)。

OpenAI Codex 協助撰寫程式、執行實驗、製作互動頁及分析報告。研究比較既有的優先規劃方法與地圖特徵，沒有主張首創演算法。共享環境只對各組合量測一次，不能據此保證在個人電腦上的即時效能。
