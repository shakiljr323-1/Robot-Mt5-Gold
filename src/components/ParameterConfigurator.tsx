import React from 'react';
import { RotateCcw } from 'lucide-react';
import {
  DEFAULT_EA_CONFIG,
  EAConfig,
  EntryTriggerMode,
  FakeoutPolicy,
  LotMode,
  MAMethod,
  SLMode,
  STRATEGY_PRESETS,
  TPMode,
  TrailingMode,
} from '../types/ea';

interface ParameterConfiguratorProps {
  config: EAConfig;
  onChange: (patch: Partial<EAConfig>) => void;
  onReset: () => void;
}

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  onToggle: (v: boolean) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({ label, description, checked, onToggle }) => (
  <div className="flex items-start justify-between gap-4 py-2.5 border-b border-slate-800/70 last:border-b-0">
    <div>
      <div className="text-sm font-medium text-slate-200">{label}</div>
      <div className="text-xs text-slate-400 mt-0.5 leading-relaxed">{description}</div>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onToggle(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
        checked
          ? 'bg-emerald-600 border-emerald-500'
          : 'bg-slate-800 border-slate-700'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white transform transition-transform mt-0.5 ${
          checked ? 'translate-x-5' : 'translate-x-1'
        }`}
      />
    </button>
  </div>
);

interface NumberFieldProps {
  label: string;
  value: number;
  step?: number;
  min?: number;
  max?: number;
  suffix?: string;
  onChange: (val: number) => void;
}

const NumberField: React.FC<NumberFieldProps> = ({
  label,
  value,
  step = 1,
  min,
  max,
  suffix,
  onChange,
}) => (
  <label className="block">
    <span className="block text-xs font-medium text-slate-400 mb-1.5">{label}</span>
    <div className="relative flex items-center">
      <input
        type="number"
        value={value}
        step={step}
        min={min}
        max={max}
        onChange={(e) => {
          const parsed = parseFloat(e.target.value);
          if (!Number.isNaN(parsed)) onChange(parsed);
        }}
        className="w-full bg-[#0B0F17] border border-slate-800 focus:border-emerald-500 rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-100 outline-none transition-colors"
      />
      {suffix && (
        <span className="absolute right-3 text-xs font-mono text-slate-500 pointer-events-none">
          {suffix}
        </span>
      )}
    </div>
  </label>
);

export const ParameterConfigurator: React.FC<ParameterConfiguratorProps> = ({
  config,
  onChange,
  onReset,
}) => {
  return (
    <div className="space-y-6">
      {/* Header & Presets Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">
            MT5 Expert Advisor Parameters
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Every change updates both the live strategy simulation and the downloadable .mq5 and .set files.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {STRATEGY_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onChange(preset.patch)}
              className="px-3 py-2 text-xs font-medium text-slate-200 bg-[#111827] hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors whitespace-nowrap"
            >
              {preset.label}
            </button>
          ))}
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white bg-slate-900 border border-slate-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>
        </div>
      </div>

      {/* 2-Column Parameter Sections Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* 1. Moving Average & Entry Engine */}
        <section className="bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="pb-3 border-b border-slate-800">
            <h3 className="text-base font-semibold text-slate-100">
              01. Moving Average Crossover & Candle Logic
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Works on any chart (_Symbol) and timeframe (PERIOD_CURRENT).
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <label className="block col-span-2 sm:col-span-1">
              <span className="block text-xs font-medium text-slate-400 mb-1.5">EA File Name</span>
              <input
                type="text"
                value={config.eaName}
                onChange={(e) =>
                  onChange({ eaName: e.target.value.replace(/[^a-zA-Z0-9_]/g, '') || DEFAULT_EA_CONFIG.eaName })
                }
                className="w-full bg-[#0B0F17] border border-slate-800 focus:border-emerald-500 rounded-lg px-3 py-2 text-sm font-mono text-slate-100 outline-none"
              />
            </label>
            <NumberField
              label="Fast MA Period"
              value={config.fastMAPeriod}
              min={5}
              max={100}
              onChange={(v) => onChange({ fastMAPeriod: v })}
            />
            <NumberField
              label="Slow MA Period"
              value={config.slowMAPeriod}
              min={15}
              max={250}
              onChange={(v) => onChange({ slowMAPeriod: v })}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <label className="block">
              <span className="block text-xs font-medium text-slate-400 mb-1.5">MA Method</span>
              <select
                value={config.maMethod}
                onChange={(e) => onChange({ maMethod: e.target.value as MAMethod })}
                className="w-full bg-[#0B0F17] border border-slate-800 focus:border-emerald-500 rounded-lg px-3 py-2 text-sm text-slate-100 outline-none"
              >
                <option value="MODE_EMA">Exponential (EMA)</option>
                <option value="MODE_SMA">Simple (SMA)</option>
                <option value="MODE_SMMA">Smoothed (SMMA)</option>
                <option value="MODE_LWMA">Linear Weighted (LWMA)</option>
              </select>
            </label>
            <NumberField
              label="Magic Number"
              value={config.magicNumber}
              min={1}
              onChange={(v) => onChange({ magicNumber: Math.round(v) })}
            />
            <NumberField
              label="Rearm Cooldown"
              value={config.rearmCooldownBars}
              min={0}
              max={20}
              suffix="bars"
              onChange={(v) => onChange({ rearmCooldownBars: Math.round(v) })}
            />
          </div>

          <div className="pt-1 space-y-2">
            <label className="block pb-2 border-b border-slate-800/70">
              <span className="block text-xs font-medium text-slate-400 mb-1.5">
                21 MA Entry Trigger Mode
              </span>
              <select
                value={config.entryTriggerMode}
                onChange={(e) => onChange({ entryTriggerMode: e.target.value as EntryTriggerMode })}
                className="w-full bg-[#0B0F17] border border-slate-800 focus:border-emerald-500 rounded-lg px-3 py-2 text-sm text-slate-100 outline-none"
              >
                <option value="MA21_50_TREND">21/50 MA Cross + 21 MA Trend Reclaim</option>
                <option value="MA21_DIRECT_CROSS">Direct 21 MA Candle Close Cross (Buy/Sell)</option>
              </select>
            </label>
            <ToggleRow
              label="Candle Open/Close Confirmation"
              description="Requires signal candle body to close in trade direction beyond the 21 MA line."
              checked={config.requireCandleCloseConfirm}
              onToggle={(v) => onChange({ requireCandleCloseConfirm: v })}
            />
            <ToggleRow
              label="Auto-Close on Opposite 21 MA Candle Close"
              description="Automatically closes open trades (in profit or loss) as soon as a candle closes across the 21 MA."
              checked={config.exitOnFastMACross}
              onToggle={(v) => onChange({ exitOnFastMACross: v })}
            />
            <ToggleRow
              label="Instant Flip After 21 MA Close Exit"
              description="Skips cooldown bars after a 21 MA close exit so the opposite signal can open immediately."
              checked={config.instantFlipOn21MACross}
              onToggle={(v) => onChange({ instantFlipOn21MACross: v })}
            />
          </div>
        </section>

        {/* 2. Smart Money Concepts (SMC) */}
        <section className="bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="pb-3 border-b border-slate-800">
            <h3 className="text-base font-semibold text-slate-100">
              02. Smart Money Concepts & Fakeout Guard
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Market structure breaks, institutional order blocks, FVGs, and S/R liquidity sweeps.
            </p>
          </div>

          <ToggleRow
            label="Enable SMC Confluence Engine"
            description="Master switch for BOS/CHoCH, Order Blocks, Fair Value Gaps, and S/R Fakeout detection."
            checked={config.enableSMC}
            onToggle={(v) => onChange({ enableSMC: v })}
          />

          <div className={`space-y-3 ${config.enableSMC ? '' : 'opacity-45 pointer-events-none'}`}>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <NumberField
                label="BOS Swing Lookback"
                value={config.bosLookback}
                min={4}
                max={20}
                suffix="bars"
                onChange={(v) => onChange({ bosLookback: Math.round(v) })}
              />
              <NumberField
                label="OB Max Distance"
                value={config.obMaxDistanceATR}
                step={0.1}
                min={0.5}
                max={5}
                suffix="ATR"
                onChange={(v) => onChange({ obMaxDistanceATR: v })}
              />
              <NumberField
                label="Min FVG Gap"
                value={config.fvgMinPoints}
                min={5}
                max={300}
                suffix="pts"
                onChange={(v) => onChange({ fvgMinPoints: Math.round(v) })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <NumberField
                label="S/R Zone Lookback"
                value={config.srLookback}
                min={15}
                max={120}
                suffix="bars"
                onChange={(v) => onChange({ srLookback: Math.round(v) })}
              />
              <label className="block">
                <span className="block text-xs font-medium text-slate-400 mb-1.5">
                  Fake Breakout Behavior
                </span>
                <select
                  value={config.fakeoutPolicy}
                  onChange={(e) => onChange({ fakeoutPolicy: e.target.value as FakeoutPolicy })}
                  className="w-full bg-[#0B0F17] border border-slate-800 focus:border-emerald-500 rounded-lg px-3 py-2 text-sm text-slate-100 outline-none"
                >
                  <option value="FILTER_TRAP">Block Breakout Trap Entries</option>
                  <option value="SWEEP_REVERSAL_BOOST">Allow Contrarian Liquidity Sweeps</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-x-4 pt-1">
              <ToggleRow
                label="Require BOS / CHoCH"
                description="Match directional structure break."
                checked={config.requireBOS}
                onToggle={(v) => onChange({ requireBOS: v })}
              />
              <ToggleRow
                label="Order Block Zones"
                description="Validate institutional OB proximity."
                checked={config.enableOrderBlock}
                onToggle={(v) => onChange({ enableOrderBlock: v })}
              />
              <ToggleRow
                label="Fair Value Gaps"
                description="Track 3-candle price imbalances."
                checked={config.enableFVG}
                onToggle={(v) => onChange({ enableFVG: v })}
              />
              <ToggleRow
                label="S/R Fakeout Filter"
                description="Detect stop-hunt wick rejections."
                checked={config.enableFakeoutFilter}
                onToggle={(v) => onChange({ enableFakeoutFilter: v })}
              />
            </div>
          </div>
        </section>

        {/* 3. Volume Profile & VWAP */}
        <section className="bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="pb-3 border-b border-slate-800">
            <h3 className="text-base font-semibold text-slate-100">
              03. Volume Profile & Session VWAP
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Institutional fair-value anchors (POC, VAH, VAL) and session VWAP deviation bands.
            </p>
          </div>

          <ToggleRow
            label="Session Anchored VWAP Filter"
            description="Avoids chasing overextended price outside VWAP standard deviation bands."
            checked={config.enableVWAP}
            onToggle={(v) => onChange({ enableVWAP: v })}
          />
          <ToggleRow
            label="Tick Volume Profile (POC / VAH / VAL)"
            description="Computes rolling high-volume nodes and value area boundaries directly in MQL5."
            checked={config.enableVolumeProfile}
            onToggle={(v) => onChange({ enableVolumeProfile: v })}
          />
          <ToggleRow
            label="Filter Low-Volume Nodes"
            description="Skips entries far outside Value Area High/Low where liquidity is thin."
            checked={config.vpAvoidLowVolume}
            onToggle={(v) => onChange({ vpAvoidLowVolume: v })}
          />

          <div className="grid grid-cols-3 gap-3 pt-1">
            <NumberField
              label="VWAP Max StdDev"
              value={config.vwapMaxStdDev}
              step={0.1}
              min={0.5}
              max={3.5}
              suffix="σ"
              onChange={(v) => onChange({ vwapMaxStdDev: v })}
            />
            <NumberField
              label="VP Lookback"
              value={config.vpLookbackBars}
              min={24}
              max={240}
              suffix="bars"
              onChange={(v) => onChange({ vpLookbackBars: Math.round(v) })}
            />
            <NumberField
              label="Histogram Bins"
              value={config.vpBins}
              min={12}
              max={48}
              onChange={(v) => onChange({ vpBins: Math.round(v) })}
            />
          </div>
        </section>

        {/* 4. Custom Noise Filters */}
        <section className="bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="pb-3 border-b border-slate-800">
            <h3 className="text-base font-semibold text-slate-100">
              04. Custom Noise & Volatility Filters
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Eliminates low-momentum chop, doji whipsaws, wide spreads, and dead sessions.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <NumberField
              label="ADX Min Threshold"
              value={config.adxMinThreshold}
              min={10}
              max={45}
              onChange={(v) => onChange({ adxMinThreshold: v })}
            />
            <NumberField
              label="ATR Min Ratio"
              value={config.atrMinRatio}
              step={0.05}
              min={0.3}
              max={1.2}
              suffix="x"
              onChange={(v) => onChange({ atrMinRatio: v })}
            />
            <NumberField
              label="ATR Max Ratio"
              value={config.atrMaxRatio}
              step={0.1}
              min={1.4}
              max={4.0}
              suffix="x"
              onChange={(v) => onChange({ atrMaxRatio: v })}
            />
            <NumberField
              label="Min Candle Body"
              value={config.minBodyEfficiencyPct}
              min={15}
              max={85}
              suffix="%"
              onChange={(v) => onChange({ minBodyEfficiencyPct: v })}
            />
            <NumberField
              label="Max Spread"
              value={config.maxSpreadPoints}
              min={5}
              max={200}
              suffix="pts"
              onChange={(v) => onChange({ maxSpreadPoints: Math.round(v) })}
            />
            <div className="grid grid-cols-2 gap-2">
              <NumberField
                label="Start Hr"
                value={config.sessionStartHour}
                min={0}
                max={23}
                onChange={(v) => onChange({ sessionStartHour: Math.round(v) })}
              />
              <NumberField
                label="End Hr"
                value={config.sessionEndHour}
                min={1}
                max={24}
                onChange={(v) => onChange({ sessionEndHour: Math.round(v) })}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-4 pt-1">
            <ToggleRow
              label="ADX Trend Guard"
              description="Skips flat sideways ranges."
              checked={config.enableADXFilter}
              onToggle={(v) => onChange({ enableADXFilter: v })}
            />
            <ToggleRow
              label="ATR Regime Filter"
              description="Avoids dead & spike bars."
              checked={config.enableATRFilter}
              onToggle={(v) => onChange({ enableATRFilter: v })}
            />
            <ToggleRow
              label="Body Efficiency"
              description="Blocks weak doji candles."
              checked={config.enableBodyEfficiency}
              onToggle={(v) => onChange({ enableBodyEfficiency: v })}
            />
            <ToggleRow
              label="Session Window"
              description="Restrict to liquid hours."
              checked={config.useSessionFilter}
              onToggle={(v) => onChange({ useSessionFilter: v })}
            />
          </div>
        </section>

        {/* 5. Risk Management, SL, TP, Partial TP & Trailing */}
        <section className="bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="pb-3 border-b border-slate-800">
            <h3 className="text-base font-semibold text-slate-100">
              05. Risk Management, Partial TP & Trailing Stop
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Customizable SL/TP calculation, partial profit booking, break-even, and daily loss cap.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <label className="block">
              <span className="block text-xs font-medium text-slate-400 mb-1.5">Lot Sizing</span>
              <select
                value={config.lotMode}
                onChange={(e) => onChange({ lotMode: e.target.value as LotMode })}
                className="w-full bg-[#0B0F17] border border-slate-800 focus:border-emerald-500 rounded-lg px-3 py-2 text-sm text-slate-100 outline-none"
              >
                <option value="RISK_PERCENT">Dynamic Risk %</option>
                <option value="FIXED_LOT">Fixed Lot Size</option>
              </select>
            </label>
            {config.lotMode === 'RISK_PERCENT' ? (
              <NumberField
                label="Risk Per Trade"
                value={config.riskPercent}
                step={0.25}
                min={0.1}
                max={5}
                suffix="%"
                onChange={(v) => onChange({ riskPercent: v })}
              />
            ) : (
              <NumberField
                label="Fixed Lots"
                value={config.fixedLotSize}
                step={0.01}
                min={0.01}
                max={20}
                onChange={(v) => onChange({ fixedLotSize: v })}
              />
            )}
            <NumberField
              label="Max Daily Loss"
              value={config.maxDailyLossPct}
              step={0.5}
              min={0.5}
              max={15}
              suffix="%"
              onChange={(v) => onChange({ maxDailyLossPct: v })}
            />

            <label className="block">
              <span className="block text-xs font-medium text-slate-400 mb-1.5">Stop Loss Mode</span>
              <select
                value={config.slMode}
                onChange={(e) => onChange({ slMode: e.target.value as SLMode })}
                className="w-full bg-[#0B0F17] border border-slate-800 focus:border-emerald-500 rounded-lg px-3 py-2 text-sm text-slate-100 outline-none"
              >
                <option value="ATR_DYNAMIC">ATR Dynamic</option>
                <option value="STRUCTURE_OB">Structure / OB Swing</option>
                <option value="FIXED_PIPS">Fixed Pips</option>
              </select>
            </label>
            <NumberField
              label={config.slMode === 'FIXED_PIPS' ? 'Stop Loss Pips' : 'SL ATR Multiplier'}
              value={config.slMode === 'FIXED_PIPS' ? config.slFixedPips : config.slATRMultiplier}
              step={config.slMode === 'FIXED_PIPS' ? 1 : 0.1}
              min={config.slMode === 'FIXED_PIPS' ? 5 : 0.5}
              suffix={config.slMode === 'FIXED_PIPS' ? 'pips' : 'x'}
              onChange={(v) =>
                onChange(
                  config.slMode === 'FIXED_PIPS' ? { slFixedPips: v } : { slATRMultiplier: v }
                )
              }
            />
            <label className="block">
              <span className="block text-xs font-medium text-slate-400 mb-1.5">Take Profit Mode</span>
              <select
                value={config.tpMode}
                onChange={(e) => onChange({ tpMode: e.target.value as TPMode })}
                className="w-full bg-[#0B0F17] border border-slate-800 focus:border-emerald-500 rounded-lg px-3 py-2 text-sm text-slate-100 outline-none"
              >
                <option value="RISK_REWARD">Risk-Reward Multiple</option>
                <option value="POC_SR_TARGET">VP Value Area / POC</option>
                <option value="FIXED_PIPS">Fixed Pips</option>
              </select>
            </label>

            <NumberField
              label={config.tpMode === 'FIXED_PIPS' ? 'Take Profit Pips' : 'Target R:R Ratio'}
              value={config.tpMode === 'FIXED_PIPS' ? config.tpFixedPips : config.tpRiskReward}
              step={config.tpMode === 'FIXED_PIPS' ? 5 : 0.1}
              min={config.tpMode === 'FIXED_PIPS' ? 10 : 1.0}
              suffix={config.tpMode === 'FIXED_PIPS' ? 'pips' : 'R'}
              onChange={(v) =>
                onChange(config.tpMode === 'FIXED_PIPS' ? { tpFixedPips: v } : { tpRiskReward: v })
              }
            />
            <NumberField
              label="Partial TP Trigger"
              value={config.partialTPTriggerR}
              step={0.1}
              min={0.5}
              max={3.0}
              suffix="R"
              onChange={(v) => onChange({ partialTPTriggerR: v })}
            />
            <NumberField
              label="Partial Close %"
              value={config.partialTPClosePct}
              step={5}
              min={10}
              max={80}
              suffix="%"
              onChange={(v) => onChange({ partialTPClosePct: v })}
            />

            <label className="block">
              <span className="block text-xs font-medium text-slate-400 mb-1.5">Trailing Mode</span>
              <select
                value={config.trailingMode}
                onChange={(e) => onChange({ trailingMode: e.target.value as TrailingMode })}
                className="w-full bg-[#0B0F17] border border-slate-800 focus:border-emerald-500 rounded-lg px-3 py-2 text-sm text-slate-100 outline-none"
              >
                <option value="ATR_TRAIL">ATR Volatility Trail</option>
                <option value="MA21_TRAIL">21 MA Dynamic Trail</option>
                <option value="FIXED_PIPS">Fixed Pips Trail</option>
              </select>
            </label>
            <NumberField
              label="Trail Start"
              value={config.trailingStartPips}
              min={5}
              suffix="pips"
              onChange={(v) => onChange({ trailingStartPips: v })}
            />
            <NumberField
              label="Break-Even Lock"
              value={config.breakEvenLockPips}
              min={0}
              max={30}
              suffix="pips"
              onChange={(v) => onChange({ breakEvenLockPips: v })}
            />
            <NumberField
              label="Trail TP Trigger"
              value={config.trailingTPTriggerPct}
              min={40}
              max={95}
              suffix="%"
              onChange={(v) => onChange({ trailingTPTriggerPct: v })}
            />
            <NumberField
              label="Trail TP Step"
              value={config.trailingTPStepPips}
              min={5}
              max={200}
              suffix="pips"
              onChange={(v) => onChange({ trailingTPStepPips: v })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 pt-1">
            <ToggleRow
              label="Partial TP"
              description="Book partial profit at TP1."
              checked={config.enablePartialTP}
              onToggle={(v) => onChange({ enablePartialTP: v })}
            />
            <ToggleRow
              label="Auto Break-Even"
              description="Shift SL after TP1 hit."
              checked={config.moveSLToBreakEven}
              onToggle={(v) => onChange({ moveSLToBreakEven: v })}
            />
            <ToggleRow
              label="Dynamic Trailing SL"
              description="SL keeps advancing with trend."
              checked={config.enableTrailingStop}
              onToggle={(v) => onChange({ enableTrailingStop: v })}
            />
            <ToggleRow
              label="Dynamic Trailing TP"
              description="TP expands forward with trend."
              checked={config.enableTrailingTP}
              onToggle={(v) => onChange({ enableTrailingTP: v })}
            />
          </div>
        </section>

        {/* 6. SMS & Mobile Push Notifications */}
        <section className="bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="pb-3 border-b border-slate-800">
            <h3 className="text-base font-semibold text-slate-100">
              06. SMS & MT5 Mobile Alert Notifications
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Instant phone SMS via Twilio/Webhook plus native MetaTrader 5 Push notifications.
            </p>
          </div>

          <div className="space-y-3">
            <label className="block">
              <span className="block text-xs font-medium text-slate-400 mb-1.5">
                Recipient Phone Number (SMS)
              </span>
              <input
                type="text"
                value={config.smsRecipientPhone}
                onChange={(e) => onChange({ smsRecipientPhone: e.target.value })}
                placeholder="+8801700000000"
                className="w-full bg-[#0B0F17] border border-slate-800 focus:border-emerald-500 rounded-lg px-3 py-2 text-sm font-mono text-slate-100 outline-none"
              />
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-400 mb-1.5">
                SMS Gateway Endpoint URL (Twilio / Textbelt / Custom Webhook)
              </span>
              <input
                type="text"
                value={config.smsWebhookUrl}
                onChange={(e) => onChange({ smsWebhookUrl: e.target.value })}
                className="w-full bg-[#0B0F17] border border-slate-800 focus:border-emerald-500 rounded-lg px-3 py-2 text-xs font-mono text-slate-200 outline-none"
              />
            </label>
          </div>

          <div className="pt-1">
            <ToggleRow
              label="MT5 Mobile Push Notification (SendNotification)"
              description="Sends zero-cost instant push alerts to MetaTrader 5 mobile app using your MetaQuotes ID."
              checked={config.enablePushNotification}
              onToggle={(v) => onChange({ enablePushNotification: v })}
            />
            <ToggleRow
              label="Direct SMS Webhook (WebRequest)"
              description="Dispatches real SMS text messages through your configured gateway when trades open or close."
              checked={config.enableSMSWebhook}
              onToggle={(v) => onChange({ enableSMSWebhook: v })}
            />
            <div className="grid grid-cols-3 gap-3 pt-2">
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.alertOnOpen}
                  onChange={(e) => onChange({ alertOnOpen: e.target.checked })}
                  className="accent-emerald-500 rounded"
                />
                Alert on Open
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.alertOnPartial}
                  onChange={(e) => onChange({ alertOnPartial: e.target.checked })}
                  className="accent-emerald-500 rounded"
                />
                Alert on Partial
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.alertOnMACrossExit}
                  onChange={(e) => onChange({ alertOnMACrossExit: e.target.checked })}
                  className="accent-emerald-500 rounded"
                />
                21 MA Exit Alert
              </label>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
