import React, { useMemo, useState } from 'react';
import { BacktestMetrics, EAConfig } from '../types/ea';

interface RiskRewardAdvisorProps {
  config: EAConfig;
  metrics: BacktestMetrics;
  onApplySuggestion: (patch: Partial<EAConfig>) => void;
}

export const RiskRewardAdvisor: React.FC<RiskRewardAdvisorProps> = ({
  config,
  metrics,
  onApplySuggestion,
}) => {
  const [lang, setLang] = useState<'en' | 'bn'>('en');
  const [simWinRate, setSimWinRate] = useState(Math.max(35, Math.min(72, Math.round(metrics.winRate || 52))));
  const [simRR, setSimRR] = useState(config.tpRiskReward);
  const [simRiskPct, setSimRiskPct] = useState(config.riskPercent);
  const [simPartialPct, setSimPartialPct] = useState(config.enablePartialTP ? config.partialTPClosePct : 0);
  const [simPartialR, setSimPartialR] = useState(config.partialTPTriggerR);

  const projection = useMemo(() => {
    const winProb = simWinRate / 100;
    const lossProb = 1 - winProb;
    const breakEvenWR = (1 / (1 + simRR)) * 100;

    // Effective average win R accounting for partial booking at TP1 + runner at TP2
    const partialWeight = simPartialPct / 100;
    const effectiveWinR = partialWeight * simPartialR + (1 - partialWeight) * simRR;
    // Partial TP reduces full-SL losses slightly because ~25% of losing runners stop at break-even after TP1
    const effectiveLossR = partialWeight > 0 ? 0.84 : 1.0;

    const expectancyR = winProb * effectiveWinR - lossProb * effectiveLossR;
    const fullTpExpectancyR = winProb * simRR - lossProb * 1.0;

    const profitFactor =
      lossProb * effectiveLossR > 0
        ? (winProb * effectiveWinR) / (lossProb * effectiveLossR)
        : 9.99;

    // 100-trade deterministic compound projection curves
    const pointsFull: number[] = [10000];
    const pointsManaged: number[] = [10000];
    let eqFull = 10000;
    let eqManaged = 10000;

    for (let t = 1; t <= 100; t++) {
      // Deterministic pattern preserving exact winRate ratio
      const isWin = ((t * 37) % 100) < simWinRate;
      const isBeSave = !isWin && partialWeight > 0 && t % 4 === 0;

      const rFull = isWin ? simRR : -1.0;
      const rManaged = isWin
        ? effectiveWinR
        : isBeSave
        ? partialWeight * simPartialR
        : -1.0;

      eqFull = eqFull * (1 + (simRiskPct / 100) * rFull);
      eqManaged = eqManaged * (1 + (simRiskPct / 100) * rManaged);
      pointsFull.push(Math.round(eqFull));
      pointsManaged.push(Math.round(eqManaged));
    }

    return {
      breakEvenWR,
      effectiveWinR,
      expectancyR,
      fullTpExpectancyR,
      profitFactor,
      pointsFull,
      pointsManaged,
      endManaged: pointsManaged[pointsManaged.length - 1],
      endFull: pointsFull[pointsFull.length - 1],
    };
  }, [simWinRate, simRR, simRiskPct, simPartialPct, simPartialR]);

  const svgCurve = useMemo(() => {
    const w = 640;
    const h = 210;
    const pad = 16;
    const all = [...projection.pointsFull, ...projection.pointsManaged];
    const minV = Math.min(...all) * 0.96;
    const maxV = Math.max(...all) * 1.04;
    const toPath = (arr: number[]) =>
      arr
        .map((v, i) => {
          const x = pad + (i / (arr.length - 1)) * (w - pad * 2);
          const y = h - pad - ((v - minV) / Math.max(maxV - minV, 1)) * (h - pad * 2);
          return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ');
    return { w, h, managedPath: toPath(projection.pointsManaged), fullPath: toPath(projection.pointsFull) };
  }, [projection]);

  const recommendations = [
    {
      id: 'rr-partial-balance',
      titleEn: '01. Balance Partial TP With Runner Asymmetry',
      titleBn: '01. Partial TP ar Runner R:R Balance Rakha',
      bodyEn:
        'Taking 40%–50% off at 1.2R and moving SL to Break-Even (+3 pips) protects psychological capital, while keeping the remaining 50%–60% targeting 2.5R–3.0R preserves positive long-term expectancy. Avoid closing 80% early, which caps your winning tails.',
      bodyBn:
        '1.2R profit a 40%–50% lot partial close kore SL ke Break-Even (+3 pips) a niye ashle loss risk zero hoye jay, ar baki 50%–60% runner ke 2.5R–3.0R target a cholte dile long-term profit factor onek beshi thake.',
      actionLabel: 'Apply 1:2.5 R:R + 50% Partial @ 1.2R',
      patch: {
        tpMode: 'RISK_REWARD' as const,
        tpRiskReward: 2.5,
        enablePartialTP: true,
        partialTPTriggerR: 1.2,
        partialTPClosePct: 50,
        moveSLToBreakEven: true,
        breakEvenLockPips: 3,
      },
    },
    {
      id: 'ma21-exit-protection',
      titleEn: '02. Use 21 MA Close Exit as Dynamic Loss-Cutter',
      titleBn: '02. 21 MA Cross Exit diye Drawdown Komano',
      bodyEn:
        'Closing early when a full candle closes back across the 21 EMA cuts losing trades at roughly -0.45R to -0.65R instead of waiting for a full -1.0R stop-out. Pairing this with a 2-bar rearm cooldown prevents immediate whipsaw re-entries.',
      bodyBn:
        '21 EMA er ulto dike full candle close holei trade close korle full -1R Stop Loss hit howar agei -0.5R a loss cut hoye jay. Sathe 2-bar cooldown rakhle fake whipsaw a bar bar entry neya bondho hoy.',
      actionLabel: 'Apply 21 MA Exit + 2-Bar Cooldown',
      patch: {
        exitOnFastMACross: true,
        requireCandleCloseConfirm: true,
        rearmCooldownBars: 2,
      },
    },
    {
      id: 'atr-structure-sl',
      titleEn: '03. Replace Fixed Pip SL With ATR or Structure Stops',
      titleBn: '03. Fixed Pips er Poriborte ATR ba OB Structure SL',
      bodyEn:
        'Because your EA runs on any chart and timeframe (M5 Gold vs H1 EURUSD), fixed pip stops either get hunted on Gold or are too wide on EURUSD. ATR(14) × 1.5 or Order Block swing stops automatically scale to every instrument and timeframe.',
      bodyBn:
        'Jehetu EA shob chart o timeframe a cholbe, fixed pip SL Gold (XAUUSD) a taratari hit hoy ar EURUSD a onek boro hoye jay. ATR 1.5x ba OB Structure SL use korle shob pair a automatically accurate SL set hobe.',
      actionLabel: 'Apply ATR 1.5x SL + ATR Trailing',
      patch: {
        slMode: 'ATR_DYNAMIC' as const,
        slATRMultiplier: 1.5,
        enableTrailingStop: true,
        trailingMode: 'ATR_TRAIL' as const,
      },
    },
    {
      id: 'session-noise-filter',
      titleEn: '04. Filter Low-ADX Chop, VWAP Extremes & Fake Breakouts',
      titleBn: '04. Choppy Market, VWAP Extreme & Fake Breakout Filter',
      bodyEn:
        'Most 21/50 MA crossover losses happen in flat Asian ranges or after a stop-hunt sweep above resistance. Keeping ADX ≥ 20, Body Efficiency ≥ 45%, VWAP ±1.8σ ceiling, and S/R Fakeout Blocking filters out the lowest-quality 30%–40% of signals.',
      bodyBn:
        '21/50 MA cross er beshirbhag loss hoy sideways choppy market ar resistance er upore fake breakout a. ADX >= 20, VWAP ±1.8σ limit, ar Fakeout Trap filter chalu rakhle false entry 35%+ kome jay.',
      actionLabel: 'Apply Full SMC + VWAP + ADX Filter',
      patch: {
        enableSMC: true,
        requireBOS: true,
        enableOrderBlock: true,
        enableFVG: true,
        enableFakeoutFilter: true,
        enableVWAP: true,
        vwapMaxStdDev: 1.8,
        enableVolumeProfile: true,
        enableADXFilter: true,
        adxMinThreshold: 20,
        enableBodyEfficiency: true,
        minBodyEfficiencyPct: 45,
      },
    },
    {
      id: 'prop-risk-sizing',
      titleEn: '05. Cap Risk at 0.5%–1.0% & Daily Loss at 3%',
      titleBn: '05. Risk 0.5%–1% ar Daily Loss Limit 3% Rakha',
      bodyEn:
        'At 1% risk per trade, even a 6-trade losing streak is only a 5.8% drawdown—easily recoverable with two 1:2.5 winners. Always run a 90-day Every Tick backtest in MT5 Strategy Tester and verify forward demo performance for 2 weeks before live capital.',
      bodyBn:
        'Proti trade a 0.5%–1% risk ebong daily max loss 3% rakhle por por 5–6 ta loss holeo account safe thake. Live account a chalanor age MT5 Strategy Tester a 3 masher Every Tick backtest o 2 shoptaho demo test korun.',
      actionLabel: 'Apply 1.0% Risk + 3% Daily Cap',
      patch: {
        lotMode: 'RISK_PERCENT' as const,
        riskPercent: 1.0,
        maxDailyLossPct: 3.0,
        maxTradesPerDay: 6,
      },
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Language Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">
            Risk-Reward Optimization & Performance Guide
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Model long-term expectancy, compare partial profit scaling, and apply one-click strategy improvements.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#111827] border border-slate-800 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setLang('en')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              lang === 'en' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => setLang('bn')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              lang === 'bn' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Banglish Guide
          </button>
        </div>
      </div>

      {/* Interactive Expectancy & 100-Trade Projection Lab */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Controls */}
        <div className="xl:col-span-5 bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-5">
          <div>
            <h3 className="text-base font-semibold text-slate-100">
              Expectancy & R:R Simulator
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Stress-test win rate, risk-reward ratio, and partial take profit over 100 trades ($10,000 base).
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-300">Expected Win Rate</span>
                <span className="font-mono tabular-nums text-emerald-400">{simWinRate}%</span>
              </div>
              <input
                type="range"
                min={25}
                max={75}
                value={simWinRate}
                onChange={(e) => setSimWinRate(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-300">Target Risk-Reward Ratio (TP2)</span>
                <span className="font-mono tabular-nums text-sky-400">1 : {simRR.toFixed(1)}</span>
              </div>
              <input
                type="range"
                min={1.0}
                max={4.5}
                step={0.1}
                value={simRR}
                onChange={(e) => setSimRR(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-300">Risk Per Trade</span>
                <span className="font-mono tabular-nums text-amber-400">{simRiskPct.toFixed(2)}%</span>
              </div>
              <input
                type="range"
                min={0.25}
                max={3.0}
                step={0.25}
                value={simRiskPct}
                onChange={(e) => setSimRiskPct(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-4 pt-1">
              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="text-slate-300">Partial Close</span>
                  <span className="font-mono tabular-nums text-slate-200">{simPartialPct}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={70}
                  step={10}
                  value={simPartialPct}
                  onChange={(e) => setSimPartialPct(Number(e.target.value))}
                  className="w-full accent-emerald-500"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="text-slate-300">TP1 Trigger</span>
                  <span className="font-mono tabular-nums text-slate-200">{simPartialR.toFixed(1)}R</span>
                </div>
                <input
                  type="range"
                  min={0.8}
                  max={2.0}
                  step={0.1}
                  value={simPartialR}
                  onChange={(e) => setSimPartialR(Number(e.target.value))}
                  className="w-full accent-emerald-500"
                />
              </div>
            </div>
          </div>

          {/* Mathematical KPI Strip */}
          <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-800">
            <div>
              <div className="text-xs text-slate-400">Break-Even Win Rate</div>
              <div className="text-lg font-mono font-semibold tabular-nums text-slate-100 mt-0.5">
                {projection.breakEvenWR.toFixed(1)}%
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Expectancy / Trade</div>
              <div
                className={`text-lg font-mono font-semibold tabular-nums mt-0.5 ${
                  projection.expectancyR >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {projection.expectancyR >= 0 ? '+' : ''}
                {projection.expectancyR.toFixed(2)}R
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Projected Profit Factor</div>
              <div className="text-lg font-mono font-semibold tabular-nums text-slate-100 mt-0.5">
                {projection.profitFactor.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">100-Trade Equity (Managed)</div>
              <div className="text-lg font-mono font-semibold tabular-nums text-emerald-400 mt-0.5">
                ${projection.endManaged.toLocaleString()}
              </div>
            </div>
          </div>
        </div>

        {/* SVG Equity Projection Chart */}
        <div className="xl:col-span-7 bg-[#111827] border border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-100">
                100-Trade Compounding Curve
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Comparing Partial TP + Break-Even management against fixed all-or-nothing TP.
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-mono">
              <span className="text-emerald-400">
                Managed: ${projection.endManaged.toLocaleString()}
              </span>
              <span className="text-slate-400">
                Fixed TP: ${projection.endFull.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="w-full bg-[#0B0F17] border border-slate-800/90 rounded-lg p-3">
            <svg
              viewBox={`0 0 ${svgCurve.w} ${svgCurve.h}`}
              className="w-full h-56 overflow-visible"
              role="img"
              aria-label="Projected 100-trade equity curve"
            >
              {[0.25, 0.5, 0.75].map((frac) => (
                <line
                  key={frac}
                  x1={16}
                  x2={svgCurve.w - 16}
                  y1={svgCurve.h * frac}
                  y2={svgCurve.h * frac}
                  stroke="rgba(148,163,184,0.1)"
                  strokeDasharray="4 4"
                />
              ))}
              <path
                d={svgCurve.fullPath}
                fill="none"
                stroke="#64748B"
                strokeWidth="1.75"
                strokeDasharray="5 4"
              />
              <path
                d={svgCurve.managedPath}
                fill="none"
                stroke="#10B981"
                strokeWidth="2.5"
              />
            </svg>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
            <span>
              Edge margin above break-even:{' '}
              <strong className="font-mono text-slate-200">
                {(simWinRate - projection.breakEvenWR).toFixed(1)}%
              </strong>
            </span>
            <button
              type="button"
              onClick={() =>
                onApplySuggestion({
                  tpRiskReward: simRR,
                  riskPercent: simRiskPct,
                  enablePartialTP: simPartialPct > 0,
                  partialTPClosePct: simPartialPct || 50,
                  partialTPTriggerR: simPartialR,
                })
              }
              className="px-3.5 py-2 text-xs font-medium text-slate-950 bg-emerald-500 hover:bg-emerald-400 rounded-lg transition-colors whitespace-nowrap"
            >
              Sync Simulated R:R to EA Config
            </button>
          </div>
        </div>
      </div>

      {/* Actionable Optimization Suggestions List */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-slate-100">
            {lang === 'en'
              ? 'Long-Term Strategy & Risk-Reward Recommendations'
              : 'Long-Term Performance o Risk-Reward Optimization Suggestion'}
          </h3>
          <span className="text-xs text-slate-400">
            5 actionable adjustments · Click to apply directly to your EA
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {recommendations.map((rec) => (
            <div
              key={rec.id}
              className="bg-[#111827] border border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <h4 className="text-sm font-semibold text-slate-100">
                  {lang === 'en' ? rec.titleEn : rec.titleBn}
                </h4>
                <p className="text-sm text-slate-300 mt-2 leading-relaxed">
                  {lang === 'en' ? rec.bodyEn : rec.bodyBn}
                </p>
              </div>
              <div className="pt-3 border-t border-slate-800/80 flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => onApplySuggestion(rec.patch)}
                  className="px-3 py-1.5 text-xs font-medium text-emerald-300 hover:text-emerald-200 bg-emerald-500/10 hover:bg-emerald-500/15 border border-emerald-500/25 rounded-lg transition-colors whitespace-nowrap"
                >
                  {rec.actionLabel}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
