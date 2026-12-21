# 資料與重現規格

## 公開資料

PathFlow 使用 Nathan Sturtevant 的 [Moving AI Lab MAPF Benchmarks](https://www.movingai.com/benchmarks/mapf.html)，採 [Open Data Commons Attribution License 1.0](https://opendatacommons.org/licenses/by/1-0/)。地圖與起終點的原始來源為 Moving AI Lab，資料介紹見 Stern et al. (2019), [Multi-Agent Pathfinding: Definitions, Variants, and Benchmarks](https://arxiv.org/abs/1906.08291)。原始資料的授權與歸屬仍然適用。

- [地圖封存檔](https://www.movingai.com/benchmarks/mapf/mapf-map.zip) 與 [隨機情境封存檔](https://www.movingai.com/benchmarks/mapf/mapf-scen-random.zip) 的 SHA-256 在 [environment.json](../results/environment.json)。下載程式只解出指定的 5 張圖與 100 份情境。
- 順序為 empty-32-32、random-32-32-10、random-32-32-20、maze-32-32-2、maze-32-32-4。每圖用 random 1 至 20，取前 5、10、25、50、100 筆。沒有依成敗移除任何案例。
- [檔案格式](https://www.movingai.com/benchmarks/formats.html) 的距離欄位不直接採用。此研究只走四方向，會用 A* 重算靜態最短距離。網頁內含 maze-32-32-4 的情境 3 和 7 各 100 組起終點，牆改為 #，座標改成 y × 寬度 + x。
- 合成走廊、互動頁的自製預設場景、公開基準各自分開。自製互動場景不算入 500 例。

## 每一列代表一次求解

| trials.csv 欄位 | 定義 |
|---|---|
| map, scenario, agents | 地圖、情境檔編號及前 N 組任務，三者共同識別配對案例 |
| strategy, seed, limit | 排序策略、亂數種子與最大抵達時間步。非隨機策略用 42 作為固定記號 |
| status, failed | ok 為全部規劃並驗證成功。reservation 為現有預約下搜尋前緣耗盡，horizon 為觸及上限且未完成，unreachable 為靜態不連通。失敗索引從 0 開始，成功為 −1 |
| free | 可行格數，密度為 agents / free |
| prep_ms, plan_ms, total_ms | 獨立 A* 和特徵排序、預約表與時空搜尋、上述合計。使用穩定時鐘，單位為毫秒。排除檔案讀寫、驗證及顯示 |
| static_expanded, expanded | 獨立與時空搜尋實際取出的有效狀態數，包含終點。失敗時只計到停止處 |
| initial_vertex, initial_swap | 獨立路徑按時間計算的兩兩同格與位置交換次數，三人同時同格計三對 |
| makespan, soc | 最晚抵達步數、所有抵達時間加總 |
| avg_wait, avg_delay | 每人平均原地等待次數、平均抵達時間減獨立最短距離 |
| p95_delay | 同一次求解中個體延遲排序後的第 ceil(0.95N) 筆 |

失敗案例的成本欄保留空白。summary.csv 中成本均值只列五個主要策略的共同成功樣本。P95 延遲欄為先算各案例百分位後再取平均。P95 執行時間是所有案例時間的線性插值百分位。主分析只取種子 42。其他四顆種子只用來量化隨機排序波動。

## 兩種額外分析

- horizon512.csv 是原資料中 57 個 horizon 結果的新增執行，只有搜尋上限改為 512。sensitivity.csv 將重試與原本的非截斷案例合併。最先到達終點的解受一致的 Manhattan 啟發式和固定 tie-break 約束，增加上限不會改變原先在 256 步內抵達的路徑。reservation 在抵達時限前已經沒有後繼。合併只用於成敗判讀，不推算 512 步的執行時間。
- retry.csv 為另外的事後估算。若固定順序失敗，取同一案例另一個策略的既有結果當第二次嘗試。時間為兩次獨立量測加總，沒有實測整合式重試系統。固定順序那一列不重試。

## 來源與研究誠信

這份專案由 OpenAI Codex 依使用者指定的研究方向協助撰寫程式、執行實驗及整理圖文。Git 提交紀錄反映實際建置流程。無人類受試者，也沒有以模擬資料替代公開基準測量。這是特定假設下的實證比較，沒有宣稱首創優先權規劃、已獲同儕審查或可對所有地圖作保證。
