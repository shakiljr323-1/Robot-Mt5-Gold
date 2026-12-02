import {
  BacktestMetrics,
  BOSMarker,
  Candle,
  EAConfig,
  FakeoutMarker,
  FVGZone,
  OrderBlockZone,
  SimulatedTrade,
  SimulationOutput,
  SRLevel,
  SymbolProfile,
  VolumeProfileBin,
  VolumeProfileSummary,
} from '../types/ea';

// Deterministic Mulberry32 PRNG for reproducible market data per symbol
function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundTo(val: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

function formatTimeLabel(barIndex: number, timeframe: string): string {
  const minutesPerBar =
    timeframe === 'M5' ? 5 : timeframe === 'M15' ? 15 : timeframe === 'H1' ? 60 : 240;
  const startEpoch = Date.UTC(2026, 10, 18, 8, 0, 0);
  const dt = new Date(startEpoch + barIndex * minutesPerBar * 60_000);
  const mo = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  const hh = String(dt.getUTCHours()).padStart(2, '0');
  const mm = String(dt.getUTCMinutes()).padStart(2, '0');
  return `${mo}-${day} ${hh}:${mm}`;
}

function computeMA(values: number[], period: number, method: EAConfig['maMethod']): number[] {
  const out = new Array<number>(values.length).fill(values[0] ?? 0);
  if (values.length === 0) return out;
  const p = Math.max(2, period);

  if (method === 'MODE_SMA') {
    let sum = 0;
    for (let i = 0; i < values.length; i++) {
      sum += values[i];
      if (i >= p) sum -= values[i - p];
      out[i] = sum / Math.min(i + 1, p);
    }
    return out;
  }

  if (method === 'MODE_LWMA') {
    for (let i = 0; i < values.length; i++) {
      const len = Math.min(i + 1, p);
      let num = 0;
      let den = 0;
      for (let k = 0; k < len; k++) {
        const w = len - k;
        num += values[i - k] * w;
        den += w;
      }
      out[i] = num / den;
    }
    return out;
  }

  const alpha = method === 'MODE_SMMA' ? 1 / p : 2 / (p + 1);
  out[0] = values[0];
  for (let i = 1; i < values.length; i++) {
    out[i] = values[i] * alpha + out[i - 1] * (1 - alpha);
  }
  return out;
}

export function runStrategySimulation(
  profile: SymbolProfile,
  config: EAConfig
): SimulationOutput {
  const totalBars = 220;
  const rng = createRng(profile.seed);
  const rawBars: {
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
  }[] = [];

  // Structured multi-regime waves: accumulation, BOS impulse, pullback, sweep, reversal
  const regimeScript = [
    { len: 26, drift: 0.22, volMult: 0.9 },
    { len: 18, drift: -0.08, volMult: 0.7 }, // mild pullback
    { len: 24, drift: 0.42, volMult: 1.25 }, // bullish BOS + FVG leg
    { len: 14, drift: -0.18, volMult: 0.85 }, // range / fakeout sweep
    { len: 28, drift: -0.38, volMult: 1.2 }, // bearish 21/50 cross & trend
    { len: 16, drift: 0.06, volMult: 0.65 }, // choppy low ADX zone
    { len: 26, drift: 0.36, volMult: 1.15 }, // bullish reversal
    { len: 18, drift: -0.14, volMult: 0.8 }, // mid-trend retest
    { len: 24, drift: 0.32, volMult: 1.1 }, // continuation
    { len: 26, drift: -0.34, volMult: 1.2 }, // late bearish cycle
  ];

  let price = profile.basePrice;
  let barIdx = 0;
  for (const reg of regimeScript) {
    for (let k = 0; k < reg.len && barIdx < totalBars; k++, barIdx++) {
      const open = price;
      const noise = (rng() - 0.5) * 2 * profile.volatility * reg.volMult;
      const impulseBoost =
        k === 4 || k === 12 ? Math.sign(reg.drift || 1) * profile.volatility * 0.95 : 0;
      const delta = reg.drift * profile.volatility + noise + impulseBoost;
      const close = open + delta;

      // Occasional stop-hunt wick near regime transitions
      const isSweepBar = k === reg.len - 2 || k === 3;
      const upperWick =
        (0.18 + rng() * 0.65) * profile.volatility * reg.volMult +
        (isSweepBar && delta < 0 ? profile.volatility * 1.15 : 0);
      const lowerWick =
        (0.18 + rng() * 0.65) * profile.volatility * reg.volMult +
        (isSweepBar && delta > 0 ? profile.volatility * 1.15 : 0);

      const high = Math.max(open, close) + upperWick;
      const low = Math.min(open, close) - lowerWick;
      const bodyRatio = Math.abs(close - open) / Math.max(high - low, profile.pipSize);
      const volume = Math.round(
        (850 + rng() * 1400) * reg.volMult * (0.75 + bodyRatio * 0.85)
      );

      rawBars.push({
        open: roundTo(open, profile.decimals),
        high: roundTo(high, profile.decimals),
        low: roundTo(low, profile.decimals),
        close: roundTo(close, profile.decimals),
        volume,
      });

      price = close;
    }
  }

  const closes = rawBars.map((b) => b.close);
  const fastMA = computeMA(closes, config.fastMAPeriod, config.maMethod);
  const slowMA = computeMA(closes, config.slowMAPeriod, config.maMethod);

  // ATR & simplified Wilder ADX
  const atrPeriod = Math.max(5, config.atrPeriod);
  const adxPeriod = Math.max(5, config.adxPeriod);
  const tr: number[] = [];
  const plusDM: number[] = [];
  const minusDM: number[] = [];

  for (let i = 0; i < rawBars.length; i++) {
    if (i === 0) {
      tr.push(rawBars[i].high - rawBars[i].low);
      plusDM.push(0);
      minusDM.push(0);
    } else {
      const prev = rawBars[i - 1];
      const cur = rawBars[i];
      tr.push(
        Math.max(
          cur.high - cur.low,
          Math.abs(cur.high - prev.close),
          Math.abs(cur.low - prev.close)
        )
      );
      const upMove = cur.high - prev.high;
      const downMove = prev.low - cur.low;
      plusDM.push(upMove > downMove && upMove > 0 ? upMove : 0);
      minusDM.push(downMove > upMove && downMove > 0 ? downMove : 0);
    }
  }

  const atrArr: number[] = new Array(rawBars.length).fill(tr[0]);
  const adxArr: number[] = new Array(rawBars.length).fill(22);
  let smTR = tr[0];
  let smPlus = 0;
  let smMinus = 0;
  let smDX = 22;

  for (let i = 1; i < rawBars.length; i++) {
    atrArr[i] = (atrArr[i - 1] * (atrPeriod - 1) + tr[i]) / atrPeriod;
    smTR = (smTR * (adxPeriod - 1) + tr[i]) / adxPeriod;
    smPlus = (smPlus * (adxPeriod - 1) + plusDM[i]) / adxPeriod;
    smMinus = (smMinus * (adxPeriod - 1) + minusDM[i]) / adxPeriod;
    const plusDI = smTR > 0 ? (100 * smPlus) / smTR : 0;
    const minusDI = smTR > 0 ? (100 * smMinus) / smTR : 0;
    const dx = plusDI + minusDI > 0 ? (100 * Math.abs(plusDI - minusDI)) / (plusDI + minusDI) : 0;
    smDX = (smDX * (adxPeriod - 1) + dx) / adxPeriod;
    adxArr[i] = Math.round(smDX * 10) / 10;
  }

  // Rolling Session VWAP + StdDev (resets every 48 bars to emulate intraday session anchoring)
  const vwapArr: number[] = [];
  const vwapUpper: number[] = [];
  const vwapLower: number[] = [];
  let cumPV = 0;
  let cumV = 0;
  let cumPV2 = 0;

  for (let i = 0; i < rawBars.length; i++) {
    if (i % 56 === 0) {
      cumPV = 0;
      cumV = 0;
      cumPV2 = 0;
    }
    const typical = (rawBars[i].high + rawBars[i].low + rawBars[i].close) / 3;
    const vol = rawBars[i].volume;
    cumPV += typical * vol;
    cumV += vol;
    cumPV2 += typical * typical * vol;
    const vwap = cumPV / Math.max(cumV, 1);
    const variance = Math.max(0, cumPV2 / Math.max(cumV, 1) - vwap * vwap);
    const std = Math.sqrt(variance);
    vwapArr.push(roundTo(vwap, profile.decimals));
    vwapUpper.push(roundTo(vwap + std * config.vwapMaxStdDev, profile.decimals));
    vwapLower.push(roundTo(vwap - std * config.vwapMaxStdDev, profile.decimals));
  }

  const candles: Candle[] = rawBars.map((b, i) => {
    const range = Math.max(b.high - b.low, profile.pipSize);
    const bodyEff = Math.round((Math.abs(b.close - b.open) / range) * 100);
    return {
      index: i,
      timeLabel: formatTimeLabel(i, profile.timeframe),
      timestamp: Date.UTC(2026, 10, 18, 8, 0, 0) + i * 900_000,
      open: b.open,
      high: b.high,
      low: b.low,
      close: b.close,
      volume: b.volume,
      fastMA: roundTo(fastMA[i], profile.decimals),
      slowMA: roundTo(slowMA[i], profile.decimals),
      vwap: vwapArr[i],
      vwapUpper: vwapUpper[i],
      vwapLower: vwapLower[i],
      atr: roundTo(atrArr[i], profile.decimals),
      adx: adxArr[i],
      bodyEfficiency: bodyEff,
    };
  });

  // 1. Fractal Swing Highs/Lows -> BOS/CHoCH + Order Blocks
  const swingStrength = Math.max(3, Math.min(7, Math.floor(config.bosLookback / 2)));
  const swingHighs: { index: number; price: number }[] = [];
  const swingLows: { index: number; price: number }[] = [];

  for (let i = swingStrength; i < candles.length - swingStrength; i++) {
    let isHigh = true;
    let isLow = true;
    for (let k = 1; k <= swingStrength; k++) {
      if (candles[i].high <= candles[i - k].high || candles[i].high < candles[i + k].high) {
        isHigh = false;
      }
      if (candles[i].low >= candles[i - k].low || candles[i].low > candles[i + k].low) {
        isLow = false;
      }
    }
    if (isHigh) swingHighs.push({ index: i, price: candles[i].high });
    if (isLow) swingLows.push({ index: i, price: candles[i].low });
  }

  const bosMarkers: BOSMarker[] = [];
  const orderBlocks: OrderBlockZone[] = [];
  let structureBias: 'BULLISH' | 'BEARISH' | 'NEUTRAL' = 'NEUTRAL';
  const structureBiasAtBar: ('BULLISH' | 'BEARISH' | 'NEUTRAL')[] = new Array(candles.length).fill(
    'NEUTRAL'
  );

  let lastBrokenHighIdx = -1;
  let lastBrokenLowIdx = -1;

  for (let i = 10; i < candles.length; i++) {
    const recentHigh = [...swingHighs].reverse().find((s) => s.index < i - 2);
    const recentLow = [...swingLows].reverse().find((s) => s.index < i - 2);

    if (recentHigh && recentHigh.index !== lastBrokenHighIdx && candles[i].close > recentHigh.price) {
      const label = structureBias === 'BEARISH' ? 'CHoCH' : 'BOS';
      bosMarkers.push({
        index: i,
        fromIndex: recentHigh.index,
        price: recentHigh.price,
        direction: 'BULLISH',
        label,
      });
      structureBias = 'BULLISH';
      lastBrokenHighIdx = recentHigh.index;

      // Locate last bearish candle before the bullish impulse -> Bullish Order Block
      for (let j = i - 1; j >= Math.max(0, i - 10); j--) {
        if (candles[j].close < candles[j].open) {
          orderBlocks.push({
            id: `ob-bull-${j}`,
            type: 'BULLISH',
            startIndex: j,
            endIndex: Math.min(candles.length - 1, j + 28),
            top: candles[j].high,
            bottom: candles[j].low,
            mitigated: false,
          });
          break;
        }
      }
    } else if (
      recentLow &&
      recentLow.index !== lastBrokenLowIdx &&
      candles[i].close < recentLow.price
    ) {
      const label = structureBias === 'BULLISH' ? 'CHoCH' : 'BOS';
      bosMarkers.push({
        index: i,
        fromIndex: recentLow.index,
        price: recentLow.price,
        direction: 'BEARISH',
        label,
      });
      structureBias = 'BEARISH';
      lastBrokenLowIdx = recentLow.index;

      // Locate last bullish candle before bearish impulse -> Bearish Order Block
      for (let j = i - 1; j >= Math.max(0, i - 10); j--) {
        if (candles[j].close > candles[j].open) {
          orderBlocks.push({
            id: `ob-bear-${j}`,
            type: 'BEARISH',
            startIndex: j,
            endIndex: Math.min(candles.length - 1, j + 28),
            top: candles[j].high,
            bottom: candles[j].low,
            mitigated: false,
          });
          break;
        }
      }
    }

    structureBiasAtBar[i] = structureBias;
  }

  // 2. Fair Value Gaps (3-candle imbalances)
  const fvgs: FVGZone[] = [];
  const minFvgDist = Math.max(profile.pipSize * 1.5, config.fvgMinPoints * (profile.pipSize * 0.1));
  for (let i = 2; i < candles.length; i++) {
    const c0 = candles[i - 2];
    const c2 = candles[i];
    if (c2.low > c0.high && c2.low - c0.high >= minFvgDist) {
      fvgs.push({
        id: `fvg-bull-${i}`,
        type: 'BULLISH',
        startIndex: i - 1,
        endIndex: Math.min(candles.length - 1, i + 20),
        top: c2.low,
        bottom: c0.high,
      });
    } else if (c2.high < c0.low && c0.low - c2.high >= minFvgDist) {
      fvgs.push({
        id: `fvg-bear-${i}`,
        type: 'BEARISH',
        startIndex: i - 1,
        endIndex: Math.min(candles.length - 1, i + 20),
        top: c0.low,
        bottom: c2.high,
      });
    }
  }

  // 3. Support / Resistance Clusters & Fake Breakout (Liquidity Sweep) detection
  const srLevels: SRLevel[] = [];
  const clusterTol = profile.volatility * 1.1;
  for (const sh of swingHighs) {
    const match = srLevels.find(
      (lv) => lv.type === 'RESISTANCE' && Math.abs(lv.price - sh.price) <= clusterTol
    );
    if (match) {
      match.price = roundTo((match.price * match.touches + sh.price) / (match.touches + 1), profile.decimals);
      match.touches += 1;
    } else {
      srLevels.push({ price: sh.price, type: 'RESISTANCE', touches: 1 });
    }
  }
  for (const sl of swingLows) {
    const match = srLevels.find(
      (lv) => lv.type === 'SUPPORT' && Math.abs(lv.price - sl.price) <= clusterTol
    );
    if (match) {
      match.price = roundTo((match.price * match.touches + sl.price) / (match.touches + 1), profile.decimals);
      match.touches += 1;
    } else {
      srLevels.push({ price: sl.price, type: 'SUPPORT', touches: 1 });
    }
  }
  srLevels.sort((a, b) => b.touches - a.touches);
  const topSRLevels = srLevels.slice(0, 6);

  const fakeouts: FakeoutMarker[] = [];
  const fakeoutByBar = new Map<number, FakeoutMarker>();
  for (let i = 15; i < candles.length; i++) {
    const bar = candles[i];
    for (const lv of topSRLevels) {
      if (
        lv.type === 'RESISTANCE' &&
        bar.high > lv.price &&
        bar.close < lv.price &&
        bar.open < lv.price
      ) {
        const mk: FakeoutMarker = { index: i, price: bar.high, type: 'BULL_TRAP' };
        fakeouts.push(mk);
        fakeoutByBar.set(i, mk);
        break;
      }
      if (
        lv.type === 'SUPPORT' &&
        bar.low < lv.price &&
        bar.close > lv.price &&
        bar.open > lv.price
      ) {
        const mk: FakeoutMarker = { index: i, price: bar.low, type: 'BEAR_TRAP' };
        fakeouts.push(mk);
        fakeoutByBar.set(i, mk);
        break;
      }
    }
  }

  // 4. Volume Profile (POC, VAH, VAL) across lookback window
  const vpStart = Math.max(0, candles.length - config.vpLookbackBars);
  const vpSlice = candles.slice(vpStart);
  let vpMin = Infinity;
  let vpMax = -Infinity;
  for (const c of vpSlice) {
    if (c.low < vpMin) vpMin = c.low;
    if (c.high > vpMax) vpMax = c.high;
  }
  const binCount = Math.max(12, Math.min(40, config.vpBins));
  const step = Math.max((vpMax - vpMin) / binCount, profile.pipSize);
  const bins: VolumeProfileBin[] = Array.from({ length: binCount }, (_, idx) => {
    const low = vpMin + idx * step;
    const high = low + step;
    return {
      priceLow: roundTo(low, profile.decimals),
      priceHigh: roundTo(high, profile.decimals),
      priceMid: roundTo((low + high) / 2, profile.decimals),
      volume: 0,
      buyVolume: 0,
      sellVolume: 0,
      inValueArea: false,
      isPOC: false,
    };
  });

  let totalProfileVol = 0;
  for (const c of vpSlice) {
    const typical = (c.high + c.low + c.close) / 3;
    const binIdx = Math.min(binCount - 1, Math.max(0, Math.floor((typical - vpMin) / step)));
    bins[binIdx].volume += c.volume;
    if (c.close >= c.open) bins[binIdx].buyVolume += c.volume;
    else bins[binIdx].sellVolume += c.volume;
    totalProfileVol += c.volume;
  }

  let pocIdx = 0;
  let maxBinVolume = 0;
  bins.forEach((b, idx) => {
    if (b.volume > maxBinVolume) {
      maxBinVolume = b.volume;
      pocIdx = idx;
    }
  });
  bins[pocIdx].isPOC = true;
  bins[pocIdx].inValueArea = true;

  // Expand Value Area around POC until 70% of volume is captured
  let accVol = bins[pocIdx].volume;
  let upperIdx = pocIdx;
  let lowerIdx = pocIdx;
  while (accVol < totalProfileVol * 0.7 && (upperIdx < binCount - 1 || lowerIdx > 0)) {
    const nextUp = upperIdx < binCount - 1 ? bins[upperIdx + 1].volume : -1;
    const nextDown = lowerIdx > 0 ? bins[lowerIdx - 1].volume : -1;
    if (nextUp >= nextDown && upperIdx < binCount - 1) {
      upperIdx++;
      bins[upperIdx].inValueArea = true;
      accVol += bins[upperIdx].volume;
    } else if (lowerIdx > 0) {
      lowerIdx--;
      bins[lowerIdx].inValueArea = true;
      accVol += bins[lowerIdx].volume;
    } else {
      break;
    }
  }

  const volumeProfile: VolumeProfileSummary = {
    bins,
    poc: bins[pocIdx].priceMid,
    vah: bins[upperIdx].priceHigh,
    val: bins[lowerIdx].priceLow,
    maxBinVolume: Math.max(1, maxBinVolume),
  };

  // 5. Strategy Backtest Engine (Executing exact user rules)
  const startingEquity = 10_000;
  let equity = startingEquity;
  let peakEquity = startingEquity;
  let maxDrawdownPct = 0;
  const equityCurve: { index: number; equity: number }[] = [{ index: 0, equity }];

  const trades: SimulatedTrade[] = [];
  let tradeId = 1;
  let filteredSignals = 0;
  let cooldownUntil = 0;

  interface ActivePosition {
    direction: 'BUY' | 'SELL';
    entryIndex: number;
    entryPrice: number;
    initialSL: number;
    currentSL: number;
    riskDist: number;
    tp1Price: number;
    tp2Price: number;
    riskUsd: number;
    remainingWeight: number;
    realizedR: number;
    partialClosed: boolean;
    confluences: string[];
  }

  let activePos: ActivePosition | null = null;
  const avgATR =
    candles.reduce((acc, c) => acc + c.atr, 0) / Math.max(1, candles.length);

  for (let i = Math.max(config.slowMAPeriod, 24); i < candles.length; i++) {
    const bar = candles[i];
    const prev = candles[i - 1];

    // Manage Active Position First
    if (activePos) {
      let closed = false;
      let exitPrice = bar.close;
      let exitReason: SimulatedTrade['exitReason'] = 'Stop Loss';

      if (activePos.direction === 'BUY') {
        // Check Partial TP1
        if (
          config.enablePartialTP &&
          !activePos.partialClosed &&
          bar.high >= activePos.tp1Price
        ) {
          const closeFrac = config.partialTPClosePct / 100;
          activePos.realizedR += closeFrac * config.partialTPTriggerR;
          activePos.remainingWeight = 1 - closeFrac;
          activePos.partialClosed = true;
          if (config.moveSLToBreakEven) {
            activePos.currentSL = Math.max(
              activePos.currentSL,
              activePos.entryPrice + config.breakEvenLockPips * profile.pipSize
            );
          }
        }

        // Update Trailing Stop
        if (config.enableTrailingStop) {
          const startDist = config.trailingStartPips * profile.pipSize;
          if (bar.high - activePos.entryPrice >= startDist) {
            let candidateSL = activePos.currentSL;
            if (config.trailingMode === 'MA21_TRAIL') {
              candidateSL = bar.fastMA - bar.atr * 0.25;
            } else if (config.trailingMode === 'ATR_TRAIL') {
              candidateSL = bar.high - bar.atr * 1.1;
            } else {
              candidateSL = bar.high - config.trailingDistancePips * profile.pipSize;
            }
            if (candidateSL > activePos.currentSL + config.trailingStepPips * profile.pipSize * 0.5) {
              activePos.currentSL = candidateSL;
            }
          }
        }

        // Dynamic Trailing TP (expands TP forward when trend pushes near TP while SL trails behind)
        if (config.enableTrailingTP) {
          const tpSpan = Math.max(activePos.tp2Price - activePos.entryPrice, profile.pipSize * 5);
          const progressPct = ((bar.high - activePos.entryPrice) / tpSpan) * 100;
          if (progressPct >= config.trailingTPTriggerPct && bar.close > bar.fastMA) {
            const stepBoost = Math.max(config.trailingTPStepPips * profile.pipSize, bar.atr * 0.9);
            activePos.tp2Price += stepBoost;
            activePos.currentSL = Math.max(
              activePos.currentSL,
              bar.close - Math.max(config.trailingDistancePips * profile.pipSize, bar.atr * 1.1)
            );
          }
        }

        // Check Stop Loss / Trailing Stop hit
        if (bar.low <= activePos.currentSL) {
          exitPrice = activePos.currentSL;
          closed = true;
          if (activePos.partialClosed) {
            exitReason =
              exitPrice <= activePos.entryPrice + config.breakEvenLockPips * profile.pipSize * 1.5
                ? 'Break-Even Stop'
                : 'Partial + Trailing SL';
          } else {
            exitReason = exitPrice > activePos.entryPrice ? 'Partial + Trailing SL' : 'Stop Loss';
          }
        } else if (bar.high >= activePos.tp2Price && !config.enableTrailingTP) {
          exitPrice = activePos.tp2Price;
          closed = true;
          exitReason = 'TP2 Target';
        } else if (
          config.exitOnFastMACross &&
          i > activePos.entryIndex &&
          bar.close < bar.fastMA
        ) {
          // 21 MA cross exit (profit or loss) -> close & prepare for next step
          exitPrice = bar.close;
          closed = true;
          exitReason =
            exitPrice >= activePos.entryPrice
              ? '21 MA Cross Exit (Profit)'
              : '21 MA Cross Exit (Loss)';
        }
      } else {
        // SELL management
        if (
          config.enablePartialTP &&
          !activePos.partialClosed &&
          bar.low <= activePos.tp1Price
        ) {
          const closeFrac = config.partialTPClosePct / 100;
          activePos.realizedR += closeFrac * config.partialTPTriggerR;
          activePos.remainingWeight = 1 - closeFrac;
          activePos.partialClosed = true;
          if (config.moveSLToBreakEven) {
            activePos.currentSL = Math.min(
              activePos.currentSL,
              activePos.entryPrice - config.breakEvenLockPips * profile.pipSize
            );
          }
        }

        if (config.enableTrailingStop) {
          const startDist = config.trailingStartPips * profile.pipSize;
          if (activePos.entryPrice - bar.low >= startDist) {
            let candidateSL = activePos.currentSL;
            if (config.trailingMode === 'MA21_TRAIL') {
              candidateSL = bar.fastMA + bar.atr * 0.25;
            } else if (config.trailingMode === 'ATR_TRAIL') {
              candidateSL = bar.low + bar.atr * 1.1;
            } else {
              candidateSL = bar.low + config.trailingDistancePips * profile.pipSize;
            }
            if (candidateSL < activePos.currentSL - config.trailingStepPips * profile.pipSize * 0.5) {
              activePos.currentSL = candidateSL;
            }
          }
        }

        // Dynamic Trailing TP for SELL
        if (config.enableTrailingTP) {
          const tpSpan = Math.max(activePos.entryPrice - activePos.tp2Price, profile.pipSize * 5);
          const progressPct = ((activePos.entryPrice - bar.low) / tpSpan) * 100;
          if (progressPct >= config.trailingTPTriggerPct && bar.close < bar.fastMA) {
            const stepBoost = Math.max(config.trailingTPStepPips * profile.pipSize, bar.atr * 0.9);
            activePos.tp2Price -= stepBoost;
            activePos.currentSL = Math.min(
              activePos.currentSL,
              bar.close + Math.max(config.trailingDistancePips * profile.pipSize, bar.atr * 1.1)
            );
          }
        }

        if (bar.high >= activePos.currentSL) {
          exitPrice = activePos.currentSL;
          closed = true;
          if (activePos.partialClosed) {
            exitReason =
              exitPrice >= activePos.entryPrice - config.breakEvenLockPips * profile.pipSize * 1.5
                ? 'Break-Even Stop'
                : 'Partial + Trailing SL';
          } else {
            exitReason = exitPrice < activePos.entryPrice ? 'Partial + Trailing SL' : 'Stop Loss';
          }
        } else if (bar.low <= activePos.tp2Price && !config.enableTrailingTP) {
          exitPrice = activePos.tp2Price;
          closed = true;
          exitReason = 'TP2 Target';
        } else if (
          config.exitOnFastMACross &&
          i > activePos.entryIndex &&
          bar.close > bar.fastMA
        ) {
          exitPrice = bar.close;
          closed = true;
          exitReason =
            exitPrice <= activePos.entryPrice
              ? '21 MA Cross Exit (Profit)'
              : '21 MA Cross Exit (Loss)';
        }
      }

      if (closed) {
        const rawDirMove =
          activePos.direction === 'BUY'
            ? exitPrice - activePos.entryPrice
            : activePos.entryPrice - exitPrice;
        const remR = rawDirMove / Math.max(activePos.riskDist, profile.pipSize);
        const totalR = roundTo(activePos.realizedR + remR * activePos.remainingWeight, 2);
        const pnlUsd = roundTo(totalR * activePos.riskUsd, 2);
        const pips = roundTo(rawDirMove / profile.pipSize, 1);

        equity = roundTo(equity + pnlUsd, 2);
        if (equity > peakEquity) peakEquity = equity;
        const dd = ((peakEquity - equity) / peakEquity) * 100;
        if (dd > maxDrawdownPct) maxDrawdownPct = dd;

        const smsPreview = `[${config.eaName}] ${activePos.direction} ${profile.symbol} (${profile.timeframe}) @ ${activePos.entryPrice.toFixed(profile.decimals)} | SL: ${activePos.initialSL.toFixed(profile.decimals)} | TP: ${activePos.tp2Price.toFixed(profile.decimals)} | ${activePos.confluences.slice(0, 3).join(' + ')}`;

        trades.push({
          id: tradeId++,
          direction: activePos.direction,
          entryIndex: activePos.entryIndex,
          exitIndex: i,
          entryTime: candles[activePos.entryIndex].timeLabel,
          exitTime: bar.timeLabel,
          entryPrice: roundTo(activePos.entryPrice, profile.decimals),
          exitPrice: roundTo(exitPrice, profile.decimals),
          initialSL: roundTo(activePos.initialSL, profile.decimals),
          tp1Price: roundTo(activePos.tp1Price, profile.decimals),
          tp2Price: roundTo(activePos.tp2Price, profile.decimals),
          partialClosed: activePos.partialClosed,
          exitReason,
          pips,
          rMultiple: totalR,
          pnlUsd,
          confluences: activePos.confluences,
          smsPreview,
        });

        activePos = null;
        cooldownUntil =
          config.instantFlipOn21MACross && exitReason.startsWith('21 MA Cross')
            ? i
            : i + config.rearmCooldownBars;
      }
    }

    equityCurve.push({ index: i, equity });

    // Evaluate New Entry Setup if flat & past cooldown
    if (!activePos && i >= cooldownUntil && i < candles.length - 3) {
      // 1. Entry Trigger Mode: Direct 21 MA Candle Close Cross OR 21/50 MA Trend Alignment
      const bullMACross = prev.fastMA <= prev.slowMA && bar.fastMA > bar.slowMA;
      const bearMACross = prev.fastMA >= prev.slowMA && bar.fastMA < bar.slowMA;

      const directBull21Cross = prev.close <= prev.fastMA && bar.close > bar.fastMA;
      const directBear21Cross = prev.close >= prev.fastMA && bar.close < bar.fastMA;

      const bullPullbackTrigger =
        config.entryTriggerMode === 'MA21_DIRECT_CROSS'
          ? directBull21Cross
          : bar.fastMA > bar.slowMA && directBull21Cross && bar.close > bar.slowMA;
      const bearPullbackTrigger =
        config.entryTriggerMode === 'MA21_DIRECT_CROSS'
          ? directBear21Cross
          : bar.fastMA < bar.slowMA && directBear21Cross && bar.close < bar.slowMA;

      let candidateDir: 'BUY' | 'SELL' | null = null;
      const confluences: string[] = [];

      if (bullMACross || bullPullbackTrigger) {
        candidateDir = 'BUY';
        confluences.push(
          bullMACross
            ? '21/50 MA Bull Cross'
            : config.entryTriggerMode === 'MA21_DIRECT_CROSS'
            ? '21 MA Candle Close Buy'
            : '21 MA Bull Reclaim'
        );
      } else if (bearMACross || bearPullbackTrigger) {
        candidateDir = 'SELL';
        confluences.push(
          bearMACross
            ? '21/50 MA Bear Cross'
            : config.entryTriggerMode === 'MA21_DIRECT_CROSS'
            ? '21 MA Candle Close Sell'
            : '21 MA Bear Reclaim'
        );
      }

      if (!candidateDir) continue;

      // 2. Candle Open/Close Confirmation ("21 cross kore candle open down/up closed korley")
      if (config.requireCandleCloseConfirm) {
        if (candidateDir === 'BUY' && !(bar.close > bar.open && bar.close > bar.fastMA)) {
          filteredSignals++;
          continue;
        }
        if (candidateDir === 'SELL' && !(bar.close < bar.open && bar.close < bar.fastMA)) {
          filteredSignals++;
          continue;
        }
        confluences.push('Candle Close Confirmed');
      }

      // 3. Custom Noise Filters: ADX, ATR Regime, Candle Efficiency
      if (config.enableADXFilter && bar.adx < config.adxMinThreshold) {
        filteredSignals++;
        continue;
      }
      if (config.enableATRFilter) {
        const atrRatio = bar.atr / Math.max(avgATR, profile.pipSize);
        if (atrRatio < config.atrMinRatio || atrRatio > config.atrMaxRatio) {
          filteredSignals++;
          continue;
        }
      }
      if (config.enableBodyEfficiency && bar.bodyEfficiency < config.minBodyEfficiencyPct) {
        filteredSignals++;
        continue;
      }

      // 4. Smart Money Concepts (BOS, Order Block, FVG, Fake Breakout)
      if (config.enableSMC) {
        if (config.requireBOS) {
          const bias = structureBiasAtBar[i];
          if (
            (candidateDir === 'BUY' && bias === 'BEARISH') ||
            (candidateDir === 'SELL' && bias === 'BULLISH')
          ) {
            filteredSignals++;
            continue;
          }
          if (bias !== 'NEUTRAL') confluences.push(`${bias === 'BULLISH' ? 'Bull' : 'Bear'} BOS`);
        }

        if (config.enableOrderBlock) {
          const nearOB = orderBlocks.find(
            (ob) =>
              ob.startIndex < i &&
              ob.endIndex >= i &&
              ((candidateDir === 'BUY' && ob.type === 'BULLISH') ||
                (candidateDir === 'SELL' && ob.type === 'BEARISH')) &&
              Math.abs(bar.close - (ob.top + ob.bottom) / 2) <=
                bar.atr * config.obMaxDistanceATR * 2.2
          );
          if (nearOB) confluences.push('Order Block Zone');
        }

        if (config.enableFVG) {
          const nearFVG = fvgs.find(
            (f) =>
              f.startIndex < i &&
              f.endIndex >= i &&
              ((candidateDir === 'BUY' && f.type === 'BULLISH') ||
                (candidateDir === 'SELL' && f.type === 'BEARISH'))
          );
          if (nearFVG) confluences.push('FVG Imbalance');
        }

        if (config.enableFakeoutFilter) {
          const recentTrap = fakeoutByBar.get(i) || fakeoutByBar.get(i - 1);
          if (recentTrap) {
            if (
              config.fakeoutPolicy === 'FILTER_TRAP' &&
              ((candidateDir === 'BUY' && recentTrap.type === 'BULL_TRAP') ||
                (candidateDir === 'SELL' && recentTrap.type === 'BEAR_TRAP'))
            ) {
              filteredSignals++;
              continue;
            }
            if (
              (candidateDir === 'BUY' && recentTrap.type === 'BEAR_TRAP') ||
              (candidateDir === 'SELL' && recentTrap.type === 'BULL_TRAP')
            ) {
              confluences.push('Sweep Reversal');
            }
          }
        }
      }

      // 5. VWAP & Volume Profile Confluence
      if (config.enableVWAP) {
        if (candidateDir === 'BUY' && bar.close > bar.vwapUpper) {
          filteredSignals++;
          continue;
        }
        if (candidateDir === 'SELL' && bar.close < bar.vwapLower) {
          filteredSignals++;
          continue;
        }
        if (
          (candidateDir === 'BUY' && bar.close >= bar.vwap) ||
          (candidateDir === 'SELL' && bar.close <= bar.vwap)
        ) {
          confluences.push('VWAP Aligned');
        }
      }

      if (config.enableVolumeProfile) {
        const nearVA =
          bar.close >= volumeProfile.val - bar.atr && bar.close <= volumeProfile.vah + bar.atr;
        if (config.vpAvoidLowVolume && !nearVA) {
          filteredSignals++;
          continue;
        }
        confluences.push('VP Value Area');
      }

      // Calculate SL & TP
      let riskDist = config.slFixedPips * profile.pipSize;
      if (config.slMode === 'ATR_DYNAMIC') {
        riskDist = Math.max(bar.atr * config.slATRMultiplier, profile.pipSize * 8);
      } else if (config.slMode === 'STRUCTURE_OB') {
        const recentWindow = candles.slice(Math.max(0, i - 6), i + 1);
        const structSL =
          candidateDir === 'BUY'
            ? Math.min(...recentWindow.map((c) => c.low)) - bar.atr * 0.35
            : Math.max(...recentWindow.map((c) => c.high)) + bar.atr * 0.35;
        riskDist = Math.max(Math.abs(bar.close - structSL), bar.atr * 0.9);
      }

      const initialSL =
        candidateDir === 'BUY' ? bar.close - riskDist : bar.close + riskDist;

      let rewardDist = riskDist * config.tpRiskReward;
      if (config.tpMode === 'FIXED_PIPS') {
        rewardDist = config.tpFixedPips * profile.pipSize;
      } else if (config.tpMode === 'POC_SR_TARGET') {
        const targetRef =
          candidateDir === 'BUY' ? volumeProfile.vah : volumeProfile.val;
        const pocDist = Math.abs(targetRef - bar.close);
        rewardDist = Math.max(pocDist, riskDist * 1.8);
      }

      const tp1Dist = riskDist * config.partialTPTriggerR;
      const tp1Price =
        candidateDir === 'BUY' ? bar.close + tp1Dist : bar.close - tp1Dist;
      const tp2Price =
        candidateDir === 'BUY' ? bar.close + rewardDist : bar.close - rewardDist;

      const riskUsd =
        config.lotMode === 'RISK_PERCENT'
          ? (equity * config.riskPercent) / 100
          : config.fixedLotSize * 1000;

      activePos = {
        direction: candidateDir,
        entryIndex: i,
        entryPrice: bar.close,
        initialSL,
        currentSL: initialSL,
        riskDist,
        tp1Price,
        tp2Price,
        riskUsd,
        remainingWeight: 1,
        realizedR: 0,
        partialClosed: false,
        confluences,
      };
    }
  }

  const wins = trades.filter((t) => t.pnlUsd > 0);
  const losses = trades.filter((t) => t.pnlUsd <= 0);
  const grossProfit = wins.reduce((s, t) => s + t.pnlUsd, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.pnlUsd, 0));
  const netPnlUsd = roundTo(equity - startingEquity, 2);
  const totalTrades = trades.length;
  const winRate = totalTrades > 0 ? roundTo((wins.length / totalTrades) * 100, 1) : 0;
  const profitFactor =
    grossLoss > 0 ? roundTo(grossProfit / grossLoss, 2) : grossProfit > 0 ? 9.99 : 0;
  const avgRMultiple =
    totalTrades > 0
      ? roundTo(trades.reduce((s, t) => s + t.rMultiple, 0) / totalTrades, 2)
      : 0;
  const maCrossExits = trades.filter((t) => t.exitReason.startsWith('21 MA Cross')).length;
  const partialTpCount = trades.filter((t) => t.partialClosed).length;

  const metrics: BacktestMetrics = {
    totalTrades,
    wins: wins.length,
    losses: losses.length,
    winRate,
    netPnlUsd,
    netReturnPct: roundTo((netPnlUsd / startingEquity) * 100, 2),
    profitFactor,
    maxDrawdownPct: roundTo(maxDrawdownPct, 2),
    avgRMultiple,
    expectancyR: avgRMultiple,
    maCrossExits,
    partialTpCount,
    filteredSignals,
    equityCurve,
  };

  return {
    candles,
    orderBlocks: orderBlocks.slice(-10),
    fvgs: fvgs.slice(-12),
    bosMarkers: bosMarkers.slice(-10),
    fakeouts: fakeouts.slice(-8),
    srLevels: topSRLevels,
    volumeProfile,
    trades,
    metrics,
  };
}
