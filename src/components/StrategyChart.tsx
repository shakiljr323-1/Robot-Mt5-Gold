import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { EAConfig, SimulationOutput, SymbolProfile } from '../types/ea';

interface StrategyChartProps {
  profile: SymbolProfile;
  config: EAConfig;
  simulation: SimulationOutput;
  selectedTradeId: number | null;
  onSelectTrade: (id: number | null) => void;
}

interface LayerState {
  ma: boolean;
  vwap: boolean;
  volumeProfile: boolean;
  orderBlocks: boolean;
  fvg: boolean;
  bos: boolean;
  fakeouts: boolean;
  trades: boolean;
}

export const StrategyChart: React.FC<StrategyChartProps> = ({
  profile,
  config,
  simulation,
  selectedTradeId,
  onSelectTrade,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(920);
  const [visibleCount, setVisibleCount] = useState(110);
  const [endOffset, setEndOffset] = useState(0);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const [layers, setLayers] = useState<LayerState>({
    ma: true,
    vwap: true,
    volumeProfile: true,
    orderBlocks: true,
    fvg: true,
    bos: true,
    fakeouts: true,
    trades: true,
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          setContainerWidth(Math.floor(entry.contentRect.width));
        }
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Jump viewport to selected trade if outside visible range
  useEffect(() => {
    if (selectedTradeId == null) return;
    const trade = simulation.trades.find((t) => t.id === selectedTradeId);
    if (!trade) return;
    const total = simulation.candles.length;
    const targetEnd = Math.min(total, trade.exitIndex + 16);
    setEndOffset(Math.max(0, total - targetEnd));
  }, [selectedTradeId, simulation.candles.length, simulation.trades]);

  const viewSlice = useMemo(() => {
    const total = simulation.candles.length;
    const end = Math.max(visibleCount, total - endOffset);
    const start = Math.max(0, end - visibleCount);
    return { start, end, bars: simulation.candles.slice(start, end) };
  }, [simulation.candles, visibleCount, endOffset]);

  const activeCandle = useMemo(() => {
    if (hoverIdx !== null && simulation.candles[hoverIdx]) {
      return simulation.candles[hoverIdx];
    }
    return viewSlice.bars[viewSlice.bars.length - 1] ?? simulation.candles[simulation.candles.length - 1];
  }, [hoverIdx, simulation.candles, viewSlice.bars]);

  const chartHeight = 450;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || viewSlice.bars.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = containerWidth * dpr;
    canvas.height = chartHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const padLeft = 14;
    const padRight = 76;
    const padTop = 18;
    const padBottom = 28;
    const plotW = containerWidth - padLeft - padRight;
    const plotH = chartHeight - padTop - padBottom;

    // Clear canvas
    ctx.fillStyle = '#0D131F';
    ctx.fillRect(0, 0, containerWidth, chartHeight);

    // Price range across visible bars
    let minP = Infinity;
    let maxP = -Infinity;
    for (const c of viewSlice.bars) {
      if (c.low < minP) minP = c.low;
      if (c.high > maxP) maxP = c.high;
      if (layers.vwap && config.enableVWAP) {
        if (c.vwapLower < minP) minP = c.vwapLower;
        if (c.vwapUpper > maxP) maxP = c.vwapUpper;
      }
    }
    const rangePad = (maxP - minP) * 0.08 || profile.pipSize * 10;
    minP -= rangePad;
    maxP += rangePad;

    const priceToY = (p: number) =>
      padTop + ((maxP - p) / Math.max(maxP - minP, 1e-9)) * plotH;
    const barStep = plotW / viewSlice.bars.length;
    const idxToX = (globalIdx: number) =>
      padLeft + (globalIdx - viewSlice.start + 0.5) * barStep;

    // Horizontal grid & price axis labels
    const gridRows = 6;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    ctx.font = '11px "JetBrains Mono", monospace';
    ctx.fillStyle = '#64748B';
    ctx.textAlign = 'left';

    for (let r = 0; r <= gridRows; r++) {
      const y = padTop + (plotH / gridRows) * r;
      const pVal = maxP - ((maxP - minP) / gridRows) * r;
      ctx.beginPath();
      ctx.moveTo(padLeft, Math.round(y) + 0.5);
      ctx.lineTo(padLeft + plotW, Math.round(y) + 0.5);
      ctx.stroke();
      ctx.fillText(pVal.toFixed(profile.decimals), padLeft + plotW + 6, y + 4);
    }

    // Volume Profile Histogram (Right side of plot area)
    if (layers.volumeProfile && config.enableVolumeProfile) {
      const vp = simulation.volumeProfile;
      const maxBarW = Math.min(92, plotW * 0.14);
      for (const bin of vp.bins) {
        const yTop = priceToY(bin.priceHigh);
        const yBot = priceToY(bin.priceLow);
        if (yBot < padTop || yTop > padTop + plotH) continue;
        const w = (bin.volume / vp.maxBinVolume) * maxBarW;
        const h = Math.max(1.5, yBot - yTop - 1);
        ctx.fillStyle = bin.isPOC
          ? 'rgba(245, 158, 11, 0.42)'
          : bin.inValueArea
          ? 'rgba(56, 189, 248, 0.22)'
          : 'rgba(100, 116, 139, 0.14)';
        ctx.fillRect(padLeft + plotW - w, yTop, w, h);
      }

      // POC horizontal reference line
      const pocY = priceToY(vp.poc);
      if (pocY >= padTop && pocY <= padTop + plotH) {
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.7)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padLeft, pocY);
        ctx.lineTo(padLeft + plotW, pocY);
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = '#F59E0B';
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.fillText('POC', padLeft + plotW - 26, pocY - 4);
      }
    }

    // Order Blocks
    if (layers.orderBlocks && config.enableSMC && config.enableOrderBlock) {
      for (const ob of simulation.orderBlocks) {
        if (ob.endIndex < viewSlice.start || ob.startIndex > viewSlice.end) continue;
        const x1 = Math.max(padLeft, idxToX(ob.startIndex));
        const x2 = Math.min(padLeft + plotW, idxToX(ob.endIndex));
        const y1 = priceToY(ob.top);
        const y2 = priceToY(ob.bottom);
        ctx.fillStyle =
          ob.type === 'BULLISH'
            ? 'rgba(16, 185, 129, 0.13)'
            : 'rgba(239, 68, 68, 0.13)';
        ctx.strokeStyle =
          ob.type === 'BULLISH'
            ? 'rgba(16, 185, 129, 0.35)'
            : 'rgba(239, 68, 68, 0.35)';
        ctx.lineWidth = 1;
        ctx.fillRect(x1, y1, Math.max(4, x2 - x1), Math.max(4, y2 - y1));
        ctx.strokeRect(x1, y1, Math.max(4, x2 - x1), Math.max(4, y2 - y1));

        ctx.fillStyle = ob.type === 'BULLISH' ? '#34D399' : '#F87171';
        ctx.font = '9px "JetBrains Mono", monospace';
        ctx.fillText(ob.type === 'BULLISH' ? 'OB+' : 'OB-', x1 + 4, y1 + 10);
      }
    }

    // Fair Value Gaps (FVG)
    if (layers.fvg && config.enableSMC && config.enableFVG) {
      for (const fvg of simulation.fvgs) {
        if (fvg.endIndex < viewSlice.start || fvg.startIndex > viewSlice.end) continue;
        const x1 = Math.max(padLeft, idxToX(fvg.startIndex));
        const x2 = Math.min(padLeft + plotW, idxToX(fvg.endIndex));
        const y1 = priceToY(fvg.top);
        const y2 = priceToY(fvg.bottom);
        ctx.fillStyle =
          fvg.type === 'BULLISH'
            ? 'rgba(56, 189, 248, 0.14)'
            : 'rgba(251, 146, 60, 0.14)';
        ctx.fillRect(x1, y1, Math.max(4, x2 - x1), Math.max(3, y2 - y1));
        ctx.fillStyle = fvg.type === 'BULLISH' ? '#38BDF8' : '#FB923C';
        ctx.font = '9px "JetBrains Mono", monospace';
        ctx.fillText('FVG', x1 + 3, y1 + 9);
      }
    }

    // BOS / CHoCH Structure Break Lines
    if (layers.bos && config.enableSMC && config.requireBOS) {
      for (const bos of simulation.bosMarkers) {
        if (bos.index < viewSlice.start || bos.fromIndex > viewSlice.end) continue;
        const x1 = Math.max(padLeft, idxToX(bos.fromIndex));
        const x2 = Math.min(padLeft + plotW, idxToX(bos.index));
        const y = priceToY(bos.price);
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = bos.direction === 'BULLISH' ? '#10B981' : '#EF4444';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x1, y);
        ctx.lineTo(x2, y);
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = bos.direction === 'BULLISH' ? '#34D399' : '#F87171';
        ctx.font = '9px "JetBrains Mono", monospace';
        ctx.fillText(bos.label, (x1 + x2) / 2 - 10, y - 4);
      }
    }

    // VWAP + Upper/Lower Bands
    if (layers.vwap && config.enableVWAP) {
      const drawLine = (
        getter: (c: (typeof viewSlice.bars)[0]) => number,
        color: string,
        dash: number[] = []
      ) => {
        ctx.save();
        ctx.setLineDash(dash);
        ctx.strokeStyle = color;
        ctx.lineWidth = dash.length ? 1 : 1.4;
        ctx.beginPath();
        viewSlice.bars.forEach((c, idx) => {
          const x = padLeft + (idx + 0.5) * barStep;
          const y = priceToY(getter(c));
          if (idx === 0 || c.index % 56 === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.restore();
      };
      drawLine((c) => c.vwapUpper, 'rgba(148, 163, 184, 0.25)', [3, 4]);
      drawLine((c) => c.vwapLower, 'rgba(148, 163, 184, 0.25)', [3, 4]);
      drawLine((c) => c.vwap, '#A78BFA');
    }

    // Candlesticks
    const candleW = Math.max(2, Math.min(10, barStep * 0.64));
    for (let i = 0; i < viewSlice.bars.length; i++) {
      const c = viewSlice.bars[i];
      const x = padLeft + (i + 0.5) * barStep;
      const isBull = c.close >= c.open;
      const color = isBull ? '#10B981' : '#EF4444';

      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(Math.round(x) + 0.5, priceToY(c.high));
      ctx.lineTo(Math.round(x) + 0.5, priceToY(c.low));
      ctx.stroke();

      const yOpen = priceToY(c.open);
      const yClose = priceToY(c.close);
      const top = Math.min(yOpen, yClose);
      const height = Math.max(1.5, Math.abs(yClose - yOpen));
      ctx.fillStyle = color;
      ctx.fillRect(x - candleW / 2, top, candleW, height);
    }

    // 21 MA (Fast) & 50 MA (Slow)
    if (layers.ma) {
      const drawMA = (getter: (c: (typeof viewSlice.bars)[0]) => number, color: string, width: number) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        viewSlice.bars.forEach((c, idx) => {
          const x = padLeft + (idx + 0.5) * barStep;
          const y = priceToY(getter(c));
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
      };
      drawMA((c) => c.slowMA, '#F59E0B', 1.8);
      drawMA((c) => c.fastMA, '#38BDF8', 1.8);
    }

    // Fake Breakout / Liquidity Sweep Markers
    if (layers.fakeouts && config.enableSMC && config.enableFakeoutFilter) {
      for (const fk of simulation.fakeouts) {
        if (fk.index < viewSlice.start || fk.index >= viewSlice.end) continue;
        const x = idxToX(fk.index);
        const y = priceToY(fk.price);
        ctx.fillStyle = '#F59E0B';
        ctx.font = '9px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(
          fk.type === 'BULL_TRAP' ? 'SWEEP' : 'SWEEP',
          x,
          fk.type === 'BULL_TRAP' ? y - 6 : y + 12
        );
      }
      ctx.textAlign = 'left';
    }

    // Simulated Trade Entry / Exit Arrows & P&L Connectors
    if (layers.trades) {
      for (const t of simulation.trades) {
        if (t.exitIndex < viewSlice.start || t.entryIndex >= viewSlice.end) continue;
        const xEntry = idxToX(t.entryIndex);
        const yEntry = priceToY(t.entryPrice);
        const xExit = idxToX(t.exitIndex);
        const yExit = priceToY(t.exitPrice);
        const isSelected = selectedTradeId === t.id;

        // Highlight selected trade SL/TP box
        if (isSelected) {
          const ySL = priceToY(t.initialSL);
          const yTP = priceToY(t.tp2Price);
          ctx.fillStyle = 'rgba(16, 185, 129, 0.08)';
          ctx.fillRect(xEntry, Math.min(yEntry, yTP), Math.max(16, xExit - xEntry), Math.abs(yTP - yEntry));
          ctx.fillStyle = 'rgba(239, 68, 68, 0.08)';
          ctx.fillRect(xEntry, Math.min(yEntry, ySL), Math.max(16, xExit - xEntry), Math.abs(ySL - yEntry));
        }

        // Connector line
        ctx.save();
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = t.pnlUsd >= 0 ? '#10B981' : '#EF4444';
        ctx.lineWidth = isSelected ? 2 : 1.25;
        ctx.beginPath();
        ctx.moveTo(xEntry, yEntry);
        ctx.lineTo(xExit, yExit);
        ctx.stroke();
        ctx.restore();

        // Entry triangle
        if (t.entryIndex >= viewSlice.start && t.entryIndex < viewSlice.end) {
          ctx.fillStyle = t.direction === 'BUY' ? '#10B981' : '#EF4444';
          ctx.beginPath();
          if (t.direction === 'BUY') {
            ctx.moveTo(xEntry, yEntry + 6);
            ctx.lineTo(xEntry - 5, yEntry + 14);
            ctx.lineTo(xEntry + 5, yEntry + 14);
          } else {
            ctx.moveTo(xEntry, yEntry - 6);
            ctx.lineTo(xEntry - 5, yEntry - 14);
            ctx.lineTo(xEntry + 5, yEntry - 14);
          }
          ctx.closePath();
          ctx.fill();
        }

        // Exit ring
        if (t.exitIndex >= viewSlice.start && t.exitIndex < viewSlice.end) {
          ctx.beginPath();
          ctx.arc(xExit, yExit, isSelected ? 5 : 3.5, 0, Math.PI * 2);
          ctx.fillStyle = '#0D131F';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = t.pnlUsd >= 0 ? '#10B981' : '#EF4444';
          ctx.stroke();
        }
      }
    }

    // Bottom Time Axis Labels
    ctx.fillStyle = '#64748B';
    ctx.font = '10px "JetBrains Mono", monospace';
    const timeStep = Math.max(8, Math.floor(viewSlice.bars.length / 6));
    for (let i = 0; i < viewSlice.bars.length; i += timeStep) {
      const x = padLeft + (i + 0.5) * barStep;
      ctx.fillText(viewSlice.bars[i].timeLabel, x - 24, chartHeight - 8);
    }

    // Interactive Crosshair
    if (hoverIdx !== null && hoverIdx >= viewSlice.start && hoverIdx < viewSlice.end) {
      const bar = simulation.candles[hoverIdx];
      const cx = idxToX(hoverIdx);
      const cy = priceToY(bar.close);
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, padTop);
      ctx.lineTo(cx, padTop + plotH);
      ctx.moveTo(padLeft, cy);
      ctx.lineTo(padLeft + plotW, cy);
      ctx.stroke();
      ctx.restore();

      // Price tag on right axis
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(padLeft + plotW + 2, cy - 9, padRight - 6, 18);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.fillText(bar.close.toFixed(profile.decimals), padLeft + plotW + 6, cy + 3);
    }
  }, [
    containerWidth,
    viewSlice,
    layers,
    config,
    simulation,
    profile,
    hoverIdx,
    selectedTradeId,
  ]);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const padLeft = 14;
    const padRight = 76;
    const plotW = containerWidth - padLeft - padRight;
    if (x < padLeft || x > padLeft + plotW) {
      setHoverIdx(null);
      return;
    }
    const relIdx = Math.floor(((x - padLeft) / plotW) * viewSlice.bars.length);
    const globalIdx = viewSlice.start + Math.max(0, Math.min(viewSlice.bars.length - 1, relIdx));
    setHoverIdx(globalIdx);
  };

  const handleCanvasClick = () => {
    if (hoverIdx === null) return;
    const hit = simulation.trades.find(
      (t) => Math.abs(t.entryIndex - hoverIdx) <= 2 || Math.abs(t.exitIndex - hoverIdx) <= 2
    );
    onSelectTrade(hit ? hit.id : null);
  };

  const toggleLayer = (key: keyof LayerState) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
      {/* Chart Header Bar: Clean OHLC Telemetry + Layer Toggles */}
      <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
          <span className="font-semibold text-slate-100 font-display text-sm">
            {profile.symbol} · {profile.timeframe}
          </span>
          {activeCandle && (
            <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-slate-400">
              <span>
                O <strong className="text-slate-200 font-normal">{activeCandle.open.toFixed(profile.decimals)}</strong>
              </span>
              <span>
                H <strong className="text-slate-200 font-normal">{activeCandle.high.toFixed(profile.decimals)}</strong>
              </span>
              <span>
                L <strong className="text-slate-200 font-normal">{activeCandle.low.toFixed(profile.decimals)}</strong>
              </span>
              <span>
                C{' '}
                <strong
                  className={
                    activeCandle.close >= activeCandle.open
                      ? 'text-emerald-400 font-medium'
                      : 'text-rose-400 font-medium'
                  }
                >
                  {activeCandle.close.toFixed(profile.decimals)}
                </strong>
              </span>
              <span className="text-sky-400">
                MA{config.fastMAPeriod} {activeCandle.fastMA.toFixed(profile.decimals)}
              </span>
              <span className="text-amber-400">
                MA{config.slowMAPeriod} {activeCandle.slowMA.toFixed(profile.decimals)}
              </span>
              <span className="text-violet-400">
                VWAP {activeCandle.vwap.toFixed(profile.decimals)}
              </span>
              <span className="text-slate-400">ADX {activeCandle.adx.toFixed(1)}</span>
            </div>
          )}
        </div>

        {/* Zoom & Pan Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setEndOffset((o) => Math.min(simulation.candles.length - visibleCount, o + 20))}
            className="px-2 py-1.5 text-xs text-slate-300 hover:text-white bg-slate-800/70 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
            title="Scroll earlier"
          >
            Earlier
          </button>
          <button
            type="button"
            onClick={() => setEndOffset((o) => Math.max(0, o - 20))}
            className="px-2 py-1.5 text-xs text-slate-300 hover:text-white bg-slate-800/70 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
            title="Scroll later"
          >
            Later
          </button>
          <button
            type="button"
            onClick={() => setVisibleCount((v) => Math.max(50, v - 20))}
            className="p-1.5 text-slate-300 hover:text-white bg-slate-800/70 hover:bg-slate-800 rounded-md transition-colors"
            aria-label="Zoom in"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setVisibleCount((v) => Math.min(200, v + 20))}
            className="p-1.5 text-slate-300 hover:text-white bg-slate-800/70 hover:bg-slate-800 rounded-md transition-colors"
            aria-label="Zoom out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setVisibleCount(110);
              setEndOffset(0);
              onSelectTrade(null);
            }}
            className="p-1.5 text-slate-300 hover:text-white bg-slate-800/70 hover:bg-slate-800 rounded-md transition-colors"
            aria-label="Reset chart view"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Overlay Layer Controls */}
      <div className="px-4 py-2 bg-[#0E1420] border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['ma', `${config.fastMAPeriod}/${config.slowMAPeriod} MA`],
              ['vwap', 'VWAP Bands'],
              ['volumeProfile', 'Volume Profile'],
              ['orderBlocks', 'Order Blocks'],
              ['fvg', 'FVG'],
              ['bos', 'BOS / CHoCH'],
              ['fakeouts', 'Sweeps'],
              ['trades', 'Trades'],
            ] as [keyof LayerState, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => toggleLayer(key)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                layers[key]
                  ? 'bg-slate-800 text-slate-100 border border-slate-700'
                  : 'text-slate-500 hover:text-slate-300 border border-transparent'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="text-slate-400 font-mono tabular-nums text-[11px] flex items-center gap-3">
          <span>POC {simulation.volumeProfile.poc.toFixed(profile.decimals)}</span>
          <span aria-hidden="true">·</span>
          <span>VAH {simulation.volumeProfile.vah.toFixed(profile.decimals)}</span>
          <span aria-hidden="true">·</span>
          <span>VAL {simulation.volumeProfile.val.toFixed(profile.decimals)}</span>
        </div>
      </div>

      {/* Interactive Canvas */}
      <div ref={containerRef} className="relative w-full">
        <canvas
          ref={canvasRef}
          style={{ width: containerWidth, height: chartHeight }}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
          onClick={handleCanvasClick}
          className="block cursor-crosshair"
        />
      </div>
    </div>
  );
};
