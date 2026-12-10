"""
Server backend Google Colab untuk Laju Saham.
Menggunakan Flask + yfinance (Python) untuk menyajikan antarmuka web (dist/)
dan endpoint API real-time serta simulasi historis saham.
"""

from datetime import datetime, timezone
from dateutil.relativedelta import relativedelta
import math
import os
import re
import time
from urllib.parse import quote

from flask import Flask, jsonify, request, send_from_directory
import requests
import yfinance as yf

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DIST_DIR = os.path.join(BASE_DIR, "dist")

TICKER_REGEX = re.compile(r"^[A-Z0-9.\-^=]{1,20}$")
ALLOWED_RANGES = {"1d", "5d", "1mo", "3mo", "6mo", "1y", "2y", "5y", "10y", "max"}
ALLOWED_INTERVALS = {"1m", "2m", "5m", "15m", "30m", "60m", "1h", "1d", "1wk", "1mo"}

app = Flask(__name__, static_folder=DIST_DIR, static_url_path="")


def sanitize_ticker(raw: str) -> str | None:
    cleaned = (raw or "").strip().upper()
    if not TICKER_REGEX.match(cleaned):
        return None
    return cleaned


def df_to_chart_points(df) -> list[dict]:
    points = []
    if df is None or df.empty:
        return points

    for idx, row in df.iterrows():
        close_val = float(row["Close"])
        if not math.isfinite(close_val):
            continue

        open_val = float(row["Open"]) if math.isfinite(float(row["Open"])) else close_val
        high_val = float(row["High"]) if math.isfinite(float(row["High"])) else max(open_val, close_val)
        low_val = float(row["Low"]) if math.isfinite(float(row["Low"])) else min(open_val, close_val)
        vol_val = float(row["Volume"]) if "Volume" in row and math.isfinite(float(row["Volume"])) else 0.0

        ts_ms = int(idx.timestamp() * 1000)
        iso_date = datetime.fromtimestamp(ts_ms / 1000, tz=timezone.utc).isoformat()

        points.append(
            {
                "timestamp": ts_ms,
                "date": iso_date,
                "open": open_val,
                "high": high_val,
                "low": low_val,
                "close": close_val,
                "volume": vol_val,
            }
        )
    return points


@app.get("/api/health")
def health():
    return jsonify({"status": "ok", "service": "laju-saham-colab-yfinance"})


@app.get("/api/stock/search")
def search_stock():
    q = (request.args.get("q") or "").strip()
    if not q or len(q) > 40:
        return jsonify({"error": "Kata kunci pencarian tidak valid."}), 400

    try:
        url = f"https://query1.finance.yahoo.com/v1/finance/search?q={quote(q)}&quotesCount=8&newsCount=0"
        resp = requests.get(
            url,
            headers={"User-Agent": "Mozilla/5.0", "Accept": "application/json"},
            timeout=10,
        )
        resp.raise_for_status()
        data = resp.json()
        quotes = []
        for item in data.get("quotes", []):
            symbol = item.get("symbol")
            qtype = item.get("quoteType")
            if symbol and qtype in {"EQUITY", "ETF", "INDEX"}:
                quotes.append(
                    {
                        "symbol": symbol,
                        "name": item.get("longname") or item.get("shortname") or symbol,
                        "exchange": item.get("exchange") or "",
                        "type": qtype or "EQUITY",
                    }
                )
            if len(quotes) >= 8:
                break
        return jsonify({"quotes": quotes})
    except Exception:
        return jsonify({"error": "Gagal mencari ticker di Yahoo Finance."}), 502


@app.get("/api/stock/realtime/<ticker>")
def realtime_stock(ticker: str):
    clean = sanitize_ticker(ticker)
    if not clean:
        return jsonify({"error": "Kode ticker saham tidak valid."}), 400

    req_range = request.args.get("range", "1d")
    req_interval = request.args.get("interval", "1m")
    period = req_range if req_range in ALLOWED_RANGES else "1d"
    interval = req_interval if req_interval in ALLOWED_INTERVALS else "1m"

    try:
        saham = yf.Ticker(clean)
        hist = saham.history(period=period, interval=interval, prepost=False)
        points = df_to_chart_points(hist)

        if not points:
            return (
                jsonify(
                    {
                        "error": f"Data saham '{clean}' tidak ditemukan. Tips: Tambahkan '.JK' di belakang kode saham Indonesia (misal: BBRI.JK)."
                    }
                ),
                404,
            )

        fast = getattr(saham, "fast_info", {}) or {}
        info = {}
        try:
            info = saham.info or {}
        except Exception:
            info = {}

        currency = fast.get("currency") or info.get("currency") or ("IDR" if clean.endswith(".JK") else "USD")
        last_price = float(fast.get("lastPrice") or points[-1]["close"])
        prev_close = float(fast.get("previousClose") or points[0]["open"])
        day_high = fast.get("dayHigh")
        day_low = fast.get("dayLow")
        last_vol = fast.get("lastVolume")

        return jsonify(
            {
                "meta": {
                    "symbol": clean,
                    "name": info.get("longName") or info.get("shortName") or clean,
                    "currency": currency,
                    "exchange": info.get("exchange") or fast.get("exchange") or "",
                    "regularMarketPrice": last_price,
                    "previousClose": prev_close,
                    "dayHigh": float(day_high) if day_high is not None else None,
                    "dayLow": float(day_low) if day_low is not None else None,
                    "volume": float(last_vol) if last_vol is not None else None,
                    "marketTime": points[-1]["timestamp"],
                    "marketState": "REGULAR",
                },
                "points": points,
                "fetchedAt": int(time.time() * 1000),
            }
        )
    except Exception:
        return jsonify({"error": f"Terjadi kesalahan saat mengambil data real-time untuk {clean}."}), 502


@app.get("/api/stock/simulate/<ticker>")
def simulate_stock(ticker: str):
    clean = sanitize_ticker(ticker)
    if not clean:
        return jsonify({"error": "Kode ticker saham tidak valid."}), 400

    try:
        months = int(request.args.get("months", "0"))
    except ValueError:
        months = 0

    if months < 1 or months > 600:
        return jsonify({"error": "Jangka waktu minimal adalah 1 bulan dan maksimal 600 bulan."}), 400

    try:
        saham = yf.Ticker(clean)
        end_dt = datetime.now(tz=timezone.utc)
        start_dt = end_dt - relativedelta(months=months)
        hist = saham.history(start=start_dt.strftime("%Y-%m-%d"), end=end_dt.strftime("%Y-%m-%d"), interval="1mo")
        points = df_to_chart_points(hist)

        if len(points) < 2:
            return (
                jsonify(
                    {
                        "error": f"Data saham '{clean}' tidak ditemukan atau riwayat waktunya terlalu pendek. Tips: Tambahkan '.JK' di belakang kode saham Indonesia (misal: BBRI.JK)."
                    }
                ),
                404,
            )

        fast = getattr(saham, "fast_info", {}) or {}
        info = {}
        try:
            info = saham.info or {}
        except Exception:
            info = {}

        currency = fast.get("currency") or info.get("currency") or ("IDR" if clean.endswith(".JK") else "USD")
        last_price = float(fast.get("lastPrice") or points[-1]["close"])

        return jsonify(
            {
                "meta": {
                    "symbol": clean,
                    "name": info.get("longName") or info.get("shortName") or clean,
                    "currency": currency,
                    "exchange": info.get("exchange") or fast.get("exchange") or "",
                    "regularMarketPrice": last_price,
                },
                "points": points,
                "monthsRequested": months,
                "fetchedAt": int(time.time() * 1000),
            }
        )
    except Exception:
        return jsonify({"error": f"Terjadi kesalahan saat mengambil data historis untuk {clean}."}), 502


@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def serve_spa(path: str):
    if not os.path.isdir(DIST_DIR):
        return (
            "Folder 'dist/' belum dibangun. Jalankan 'npm install && npm run build' terlebih dahulu.",
            500,
        )
    target = os.path.join(DIST_DIR, path)
    if path and os.path.isfile(target):
        return send_from_directory(DIST_DIR, path)
    return send_from_directory(DIST_DIR, "index.html")


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "3000"))
    app.run(host="0.0.0.0", port=port, threaded=True, use_reloader=False)
