# TraceGuard — Graph-Based Cybercrime Transaction Analyser

A local educational web application based on the attached C transaction-graph program.

## Included features

- Add and display accounts
- Record and display transactions
- Directed weighted transaction network visualization
- BFS traversal (queue / level order)
- DFS traversal (recursive depth-first exploration)
- Ford–Fulkerson maximum-flow analysis (augmenting paths and residual graph)
- Four anomaly checks from the C source:
  - R1: high-value transaction (>= 50,000)
  - R2: high transaction count (>= 6)
  - R3: at least 4 distinct receivers
  - R4: outgoing amount >= 90% of received amount, with minimum received amount 50,000
- Risk scoring and selection-sort ranking
- Reloadable synthetic sample dataset

The Python backend is a direct web-oriented port of the algorithms and thresholds in the supplied C program. The frontend calls the Flask API; it does not run the C program inside the browser.

## Requirements

- Windows 10/11, macOS, or Linux
- Python 3.10+
- Internet connection only for the optional Google Fonts import; the app itself runs locally.

## Run on Windows

1. Extract the ZIP file.
2. Open the extracted `graph_cybercrime_webapp` folder.
3. Click the address bar in File Explorer, type `cmd`, and press Enter.
4. Create and activate a virtual environment (recommended):

   ```bat
   py -m venv .venv
   .venv\Scripts\activate
   ```

5. Install Flask:

   ```bat
   py -m pip install -r requirements.txt
   ```

6. Start the web application:

   ```bat
   py app.py
   ```

7. Open this address in your browser:

   `http://127.0.0.1:5000`

Keep the terminal window open while using the site. Press Ctrl+C in that window to stop the server.

## Run on macOS / Linux

```bash
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r requirements.txt
python3 app.py
```

Then visit `http://127.0.0.1:5000`.

## How the algorithms are distinguished

| Module | Main purpose | Output |
|---|---|---|
| BFS | Explore nearest reachable nodes first | Visit order and level |
| DFS | Follow a branch deeply before backtracking | Visit order and depth |
| Ford–Fulkerson | Calculate maximum flow between two nodes | Augmenting paths and total flow |
| R1–R4 | Apply separate transaction-pattern rules | Matched transactions/accounts |
| Selection sort | Rank account profiles by score | Ordered investigation-priority list |

## Important limitations

- This is a classroom/demo prototype, not a production financial-crime detection system.
- A rule match, risk score, large transfer, or graph path is not proof of illegal activity.
- The sample dataset uses synthetic labels and values.
- The server binds to `127.0.0.1` (this computer only). Do not expose this demo publicly.
- Data is held in memory and resets when the server restarts or the sample dataset is reloaded.
- There is no authentication, persistent database, or real bank integration.

## Project structure

```text
graph_cybercrime_webapp/
├── app.py
├── requirements.txt
├── README.md
├── templates/
│   └── index.html
└── static/
    ├── app.js
    └── style.css
```

## Algorithm graph visualisations

The algorithm pages now include dedicated canvas-based visualisations:

- **BFS:** visited accounts display their discovery level and visit-order number.
- **DFS:** visited accounts display their depth and visit-order number.
- **Ford–Fulkerson:** source and destination are emphasised, and edges used by augmenting paths are highlighted.
- **Anomaly detection:** accounts with one or more rule-score contributions are highlighted in the transaction network.
- **Risk ranking:** a horizontal bar chart compares account scores in ranked order.

Run an algorithm from its page to refresh its graph. These are visual explanations of the existing algorithm outputs; the underlying scoring and traversal logic is unchanged.
