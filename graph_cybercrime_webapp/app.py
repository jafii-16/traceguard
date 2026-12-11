from flask import Flask, render_template, request, jsonify
from collections import deque
from copy import deepcopy

app = Flask(__name__)

# Thresholds preserved from the supplied C program.
MAX_ACC = 50
MAX_TXN = 500
HIGH_AMOUNT = 50000
HIGH_COUNT = 6
FANOUT_LIMIT = 4
PASS_RATIO = 0.90
PASS_MIN_IN = 50000
REPORT_SCORE = 4

SAMPLE_ACCOUNTS = [
    {"acc_no": 1001, "name": "Northstar Stores"},
    {"acc_no": 1002, "name": "Bluewave Traders"},
    {"acc_no": 1003, "name": "Cedar Supplies"},
    {"acc_no": 1004, "name": "Maple Retail"},
    {"acc_no": 1005, "name": "Orbit Services"},
    {"acc_no": 1006, "name": "Silverline Exports"},
    {"acc_no": 1007, "name": "Summit Wholesale"},
    {"acc_no": 1008, "name": "Greenfield Market"},
    {"acc_no": 1009, "name": "Pioneer Logistics"},
    {"acc_no": 1010, "name": "Redwood Ventures"},
]
SAMPLE_TRANSACTIONS = [
    (1001,1002,120000),(1001,1002,80000),(1001,1009,5000),
    (1002,1003,45000),(1002,1004,45000),(1002,1005,40000),
    (1002,1006,50000),(1002,1008,12000),(1003,1007,44000),
    (1004,1007,43000),(1005,1007,39000),(1006,1008,49000),
    (1007,1008,60000),(1007,1010,61000),(1009,1010,3000),
    (1010,1001,2000),(1010,1009,1500),(1003,1009,1000)
]

accounts = []
transactions = []

def reset_data():
    global accounts, transactions
    accounts = deepcopy(SAMPLE_ACCOUNTS)
    transactions = [
        {"from": u, "to": v, "amount": amount, "id": i + 1}
        for i, (u, v, amount) in enumerate(SAMPLE_TRANSACTIONS)
    ]

def account_index(acc_no):
    for i, a in enumerate(accounts):
        if a["acc_no"] == acc_no:
            return i
    return -1

def graph_data():
    # Keep parallel transaction records for anomaly counts, and aggregate
    # capacities for Ford-Fulkerson just as the C adjacency matrix does.
    adj = [[] for _ in accounts]
    cap = [[0 for _ in accounts] for _ in accounts]
    for tx in transactions:
        u, v = account_index(tx["from"]), account_index(tx["to"])
        if u >= 0 and v >= 0:
            adj[u].append((v, tx["amount"]))
            cap[u][v] += tx["amount"]
    return adj, cap

def bfs(start_no):
    s = account_index(start_no)
    if s < 0:
        raise ValueError("Start account was not found.")
    adj, _ = graph_data()
    levels = [-1] * len(accounts)
    levels[s] = 0
    q = deque([s])
    order = []
    while q:
        u = q.popleft()
        order.append({"account": accounts[u]["acc_no"], "name": accounts[u]["name"], "level": levels[u]})
        for v, _ in adj[u]:
            if levels[v] == -1:
                levels[v] = levels[u] + 1
                q.append(v)
    return {"algorithm": "Breadth-First Search (BFS)", "start": start_no,
            "visited": order, "reachable": max(0, len(order)-1),
            "explanation": "BFS explores the transaction network level by level using a queue."}

def dfs(start_no):
    s = account_index(start_no)
    if s < 0:
        raise ValueError("Start account was not found.")
    adj, _ = graph_data()
    visited = [False] * len(accounts)
    order = []
    def visit(u, depth):
        visited[u] = True
        order.append({"account": accounts[u]["acc_no"], "name": accounts[u]["name"], "depth": depth})
        for v, _ in adj[u]:
            if not visited[v]:
                visit(v, depth + 1)
    visit(s, 0)
    return {"algorithm": "Depth-First Search (DFS)", "start": start_no,
            "visited": order, "network_size": len(order),
            "explanation": "DFS follows one transaction path as deeply as possible before backtracking."}

def ford_fulkerson(source_no, target_no):
    s, t = account_index(source_no), account_index(target_no)
    if s < 0 or t < 0 or s == t:
        raise ValueError("Choose two different existing accounts.")
    _, capacity = graph_data()
    n = len(accounts)
    residual = [row[:] for row in capacity]
    paths = []
    total = 0
    while True:
        visited = [False] * n
        parent = [-1] * n
        def augment(u, flow):
            if u == t:
                return flow
            visited[u] = True
            for v in range(n):
                if not visited[v] and residual[u][v] > 0:
                    parent[v] = u
                    f = augment(v, min(flow, residual[u][v]))
                    if f > 0:
                        return f
            return 0
        flow = augment(s, 10**30)
        if flow == 0:
            break
        path_indices = []
        v = t
        while v != s:
            u = parent[v]
            residual[u][v] -= flow
            residual[v][u] += flow
            path_indices.append(v)
            v = u
        path_indices.append(s)
        path_indices.reverse()
        paths.append({"accounts": [accounts[i]["acc_no"] for i in path_indices], "bottleneck": flow})
        total += flow
    return {"algorithm": "Ford–Fulkerson Maximum Flow", "source": source_no,
            "target": target_no, "max_flow": total, "paths": paths,
            "explanation": "Computes maximum flow between the selected nodes using augmenting paths and a residual graph. It is a network-flow analysis, not a crime classifier."}

def build_profiles():
    n = len(accounts)
    profiles = [{"idx": i, "score": 0, "high_value": 0, "count": 0,
                 "receivers": 0, "sent": 0, "received": 0, "pass_through": False}
                for i in range(n)]
    seen = set()
    for tx in transactions:
        u, v, amount = account_index(tx["from"]), account_index(tx["to"]), tx["amount"]
        if u < 0 or v < 0:
            continue
        profiles[u]["sent"] += amount
        profiles[v]["received"] += amount
        profiles[u]["count"] += 1
        profiles[v]["count"] += 1
        if amount >= HIGH_AMOUNT:
            profiles[u]["high_value"] += 1
        if (u, v) not in seen:
            seen.add((u, v))
            profiles[u]["receivers"] += 1
    for p in profiles:
        p["pass_through"] = p["received"] >= PASS_MIN_IN and p["sent"] >= PASS_RATIO * p["received"]
        p["r1"] = 3 * p["high_value"]
        p["r2"] = 2 if p["count"] >= HIGH_COUNT else 0
        p["r3"] = 3 if p["receivers"] >= FANOUT_LIMIT else 0
        p["r4"] = 2 if p["pass_through"] else 0
        p["score"] = p["r1"] + p["r2"] + p["r3"] + p["r4"]
        p["risk"] = "HIGH" if p["score"] >= 8 else "MEDIUM" if p["score"] >= REPORT_SCORE else "LOW" if p["score"] > 0 else "NONE"
        p["account"] = accounts[p["idx"]]["acc_no"]
        p["name"] = accounts[p["idx"]]["name"]
    return profiles

def anomalies():
    profiles = build_profiles()
    r1 = [t for t in transactions if t["amount"] >= HIGH_AMOUNT]
    r2 = [p for p in profiles if p["count"] >= HIGH_COUNT]
    r3 = [p for p in profiles if p["receivers"] >= FANOUT_LIMIT]
    r4 = [p for p in profiles if p["pass_through"]]
    return {
        "rules": [
            {"id":"R1","name":"High-value transactions","threshold":f"Amount ≥ {HIGH_AMOUNT:,}",
             "description":"Flags individual transactions at or above the configured value threshold.",
             "matches":r1, "count":len(r1)},
            {"id":"R2","name":"High transaction count","threshold":f"Count ≥ {HIGH_COUNT}",
             "description":"Flags accounts involved in at least the configured number of transactions.",
             "matches":r2, "count":len(r2)},
            {"id":"R3","name":"Many distinct receivers","threshold":f"Receivers ≥ {FANOUT_LIMIT}",
             "description":"Flags accounts sending funds to at least the configured number of distinct receivers.",
             "matches":r3, "count":len(r3)},
            {"id":"R4","name":"Pass-through pattern","threshold":f"Sent ≥ {PASS_RATIO*100:.0f}% of received; received ≥ {PASS_MIN_IN:,}",
             "description":"Flags accounts whose outgoing amount is at least 90% of incoming amount, once minimum incoming volume is met.",
             "matches":r4, "count":len(r4)}
        ],
        "profiles": profiles
    }

def ranked_profiles():
    # Selection sort, matching the ordering method in the supplied C program.
    p = build_profiles()
    for i in range(len(p)-1):
        best = i
        for j in range(i+1, len(p)):
            if p[j]["score"] > p[best]["score"] or (p[j]["score"] == p[best]["score"] and p[j]["sent"] > p[best]["sent"]):
                best = j
        p[i], p[best] = p[best], p[i]
    return p

@app.get("/")
def home():
    return render_template("index.html")

@app.get("/api/data")
def api_data():
    return jsonify({"accounts": accounts, "transactions": transactions,
                    "summary":{"account_count":len(accounts),"transaction_count":len(transactions),
                               "total_value":sum(t["amount"] for t in transactions)}})

@app.post("/api/reset")
def api_reset():
    reset_data()
    return jsonify({"message":"Sample dataset reloaded."})

@app.post("/api/accounts")
def api_add_account():
    data = request.get_json(force=True)
    try:
        no = int(data.get("acc_no"))
        name = str(data.get("name","")).strip()
        if not name or len(name) > 31: raise ValueError("Name must contain 1–31 characters.")
        if len(accounts) >= MAX_ACC: raise ValueError("Account limit reached.")
        if account_index(no) != -1: raise ValueError("That account number already exists.")
        accounts.append({"acc_no":no,"name":name})
        return jsonify({"message":"Account added."}), 201
    except (ValueError, TypeError) as e:
        return jsonify({"error":str(e)}), 400

@app.post("/api/transactions")
def api_add_transaction():
    data = request.get_json(force=True)
    try:
        u, v, amount = int(data.get("from")), int(data.get("to")), int(data.get("amount"))
        if account_index(u) < 0 or account_index(v) < 0: raise ValueError("Select two existing accounts.")
        if u == v: raise ValueError("An account cannot transfer to itself.")
        if amount <= 0: raise ValueError("Amount must be greater than zero.")
        if len(transactions) >= MAX_TXN: raise ValueError("Transaction limit reached.")
        transactions.append({"from":u,"to":v,"amount":amount,"id":len(transactions)+1})
        return jsonify({"message":"Transaction recorded."}), 201
    except (ValueError, TypeError) as e:
        return jsonify({"error":str(e)}), 400

@app.get("/api/analysis")
def api_analysis():
    return jsonify(anomalies())

@app.get("/api/ranking")
def api_ranking():
    p = ranked_profiles()
    return jsonify({"rankings":p,"recommended_count":sum(x["score"] >= REPORT_SCORE for x in p),
                    "note":"Scores are rule-based investigation indicators, not proof of cybercrime."})

@app.get("/api/bfs")
def api_bfs():
    try: return jsonify(bfs(int(request.args.get("start"))))
    except (ValueError, TypeError) as e: return jsonify({"error":str(e)}), 400

@app.get("/api/dfs")
def api_dfs():
    try: return jsonify(dfs(int(request.args.get("start"))))
    except (ValueError, TypeError) as e: return jsonify({"error":str(e)}), 400

@app.get("/api/ford-fulkerson")
def api_ford():
    try:
        return jsonify(ford_fulkerson(int(request.args.get("source")), int(request.args.get("target"))))
    except (ValueError, TypeError) as e: return jsonify({"error":str(e)}), 400

@app.get("/api/graph")
def api_graph():
    adj, cap = graph_data()
    nodes = [{"id":a["acc_no"],"name":a["name"]} for a in accounts]
    edges = []
    for tx in transactions:
        edges.append({"from":tx["from"],"to":tx["to"],"amount":tx["amount"]})
    return jsonify({"nodes":nodes,"edges":edges})

reset_data()

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
