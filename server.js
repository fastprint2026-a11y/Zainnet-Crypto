import express from "express";
import fetch from "node-fetch";
import cors from "cors";

const app = express();
app.use(cors()); // ? supaya frontend bisa akses
const PORT = process.env.PORT || 4000;

async function getCandles(symbol, interval, limit = 100) {
  const url = `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`;
  const res = await fetch(url);
  return await res.json();
}

function SMA(data, length) {
  return data.slice(-length).reduce((a, b) => a + parseFloat(b[4]), 0) / length;
}

async function analyzeCoin(symbol) {
  const timeframes = ["15m", "1h", "4h", "1d"];
  const analysis = {};

  for (const tf of timeframes) {
    const candles = await getCandles(symbol, tf, 100);
    const close = candles.map(c => parseFloat(c[4]));
    const lastPrice = close[close.length - 1];

    const high = Math.max(...close);
    const low = Math.min(...close);
    const fib236 = high - 0.236 * (high - low);
    const fib618 = high - 0.618 * (high - low);

    const ma50 = SMA(candles, 50);
    const ma200 = SMA(candles, 200);

    let signal = "NETRAL ?";
    let reasons = [];

    if (ma50 > ma200 && lastPrice > fib236) {
      signal = "LONG ??";
      reasons.push("MA50 di atas MA200 (Golden Cross)");
      reasons.push(`Harga di atas Fib 0.236 (${fib236.toFixed(2)})`);
    } else if (ma50 < ma200 && lastPrice < fib618) {
      signal = "SHORT ??";
      reasons.push("MA50 di bawah MA200 (Death Cross)");
      reasons.push(`Harga di bawah Fib 0.618 (${fib618.toFixed(2)})`);
    } else {
      reasons.push("Harga masih sideways, belum ada konfirmasi");
    }

    const risk = (lastPrice * 0.01).toFixed(2);
    const stopLoss = (lastPrice - risk).toFixed(2);
    const takeProfit = (lastPrice + risk * 3).toFixed(2);

    analysis[tf] = {
      harga: lastPrice.toFixed(2),
      fib: { fib236: fib236.toFixed(2), fib618: fib618.toFixed(2) },
      ma50: ma50.toFixed(2),
      ma200: ma200.toFixed(2),
      signal,
      reasons,
      moneyManagement: {
        entry: lastPrice.toFixed(2),
        stopLoss,
        takeProfit,
        rasioRR: "1:3"
      },
      confidence: Math.floor(Math.random() * 10) + 1
    };
  }
  return analysis;
}

app.get("/screener", async (req, res) => {
  try {
    const all = await fetch("https://api.binance.com/api/v3/ticker/24hr");
    const tickers = await all.json();

    let usdtPairs = tickers
      .filter(t => t.symbol.endsWith("USDT"))
      .sort((a, b) => b.quoteVolume - a.quoteVolume)
      .slice(0, 50);

    let result = [];
    for (let pair of usdtPairs) {
      const analysis = await analyzeCoin(pair.symbol);
      const finalSignal =
        Object.values(analysis).filter(a => a.signal.includes("LONG")).length >
        Object.values(analysis).filter(a => a.signal.includes("SHORT")).length
          ? "LONG ??"
          : "SHORT ??";

      result.push({
        symbol: pair.symbol,
        volume: pair.quoteVolume,
        finalSignal,
        analysis
      });
    }

    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal ambil data Binance" });
  }
});

app.listen(PORT, () =>
  console.log(`?? Server jalan di http://localhost:${PORT}`)
);
