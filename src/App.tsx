import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import {
  DEFAULT_EA_CONFIG,
  EAConfig,
  STRATEGY_PRESETS,
  SYMBOLS,
} from './types/ea';
import { runStrategySimulation } from './engine/marketSimulation';
import { generateMQL5Source } from './engine/mql5Generator';
import { StrategyChart } from './components/StrategyChart';
import { ParameterConfigurator } from './components/ParameterConfigurator';
import { Mql5CodeStudio } from './components/Mql5CodeStudio';
import { RiskRewardAdvisor } from './components/RiskRewardAdvisor';

type WorkspaceTab = 'lab' | 'parameters' | 'code' | 'advisor';
type TradeFilter = 'all' | 'wins' | 'losses' | 'ma21';

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('lab');
  const [symbolId, setSymbolId] = useState<string>(SYMBOLS[0].id);
  const [config, setConfig] = useState<EAConfig>(DEFAULT_EA_CONFIG);
  const [selectedTradeId, setSelectedTradeId] = useState<number | null>(null);
  const [tradeFilter, setTradeFilter] = useState<TradeFilter>('all');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const activeProfile = useMemo(
    () => SYMBOLS.find((s) => s.id === symbolId) ?? SYMBOLS[0],
    [symbolId]
  );

  const simulation = useMemo(
    () => runStrategySimulation(activeProfile, config),
    [activeProfile, config]
  );

  const filteredTrades = useMemo(() => {
    const list = [...simulation.trades].reverse();
    if (tradeFilter === 'wins') return list.filter((t) => t.pnlUsd > 0);
    if (tradeFilter === 'losses') return list.filter((t) => t.pnlUsd <= 0);
    if (tradeFilter === 'ma21')
      return list.filter((t) => t.exitReason.startsWith('21 MA Cross'));
    return list;
  }, [simulation.trades, tradeFilter]);

  const activeTrade = useMemo(() => {
    if (selectedTradeId !== null) {
      return simulation.trades.find((t) => t.id === selectedTradeId) ?? simulation.trades[simulation.trades.length - 1];
    }
    return simulation.trades[simulation.trades.length - 1];
  }, [selectedTradeId, simulation.trades]);

  const notify = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

  const updateConfig = (patch: Partial<EAConfig>, message?: string) => {
    setConfig((prev) => ({ ...prev, ...patch }));
    if (message) notify(message);
  };

  const handleDownloadMQ5 = () => {
    const source = generateMQL5Source(config);
    const blob = new Blob([source], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${config.eaName}.mq5`;
    link.click();
    URL.revokeObjectURL(url);
    notify(`Downloaded ${config.eaName}.mq5`);
  };

  const navItems: { id: WorkspaceTab; label: string }[] = [
    { id: 'lab', label: 'Strategy Lab' },
    { id: 'parameters', label: 'EA Parameters' },
    { id: 'code', label: 'MQL5 Source' },
    { id: 'advisor', label: 'RR Advisor' },
  ];

  const m = simulation.metrics;

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex flex-col">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-[#0B0F17]/95 backdrop-blur border-b border-slate-800/90">
        <div className="max-w-[1480px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('lab')}
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            QuantForge MT5
          </button>

          {/* Zone 2: 4 Clean Single-Line Navigation Links */}
          <nav
            aria-label="Primary"
            className="flex items-center gap-6 overflow-x-auto no-scrollbar"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative py-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 bg-emerald-500" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleDownloadMQ5}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-950 bg-emerald-500 hover:bg-emerald-400 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download .mq5
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-[1480px] w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === 'lab' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Workspace Sidebar: Chart, Presets & Quick Logic Toggles */}
            <aside className="lg:col-span-3 bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-6">
              {/* Chart & Timeframe Selector */}
              <div className="space-y-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-100">
                    Chart & Timeframe Test
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    EA adapts to any attached MT5 chart automatically.
                  </p>
                </div>
                <select
                  aria-label="Select market symbol and timeframe"
                  value={symbolId}
                  onChange={(e) => {
                    setSymbolId(e.target.value);
                    setSelectedTradeId(null);
                  }}
                  className="w-full bg-[#0B0F17] border border-slate-800 focus:border-emerald-500 rounded-lg px-3 py-2 text-sm text-slate-100 outline-none"
                >
                  {SYMBOLS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.symbol} · {s.timeframe} ({s.name})
                    </option>
                  ))}
                </select>
              </div>

              {/* Strategy Presets */}
              <div className="space-y-2.5 pt-4 border-t border-slate-800">
                <div className="text-xs font-medium text-slate-400">Strategy Profiles</div>
                <div className="grid grid-cols-1 gap-1.5">
                  {STRATEGY_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => updateConfig(preset.patch, `Loaded ${preset.label}`)}
                      className="text-left px-3 py-2 rounded-lg bg-[#0B0F17] hover:bg-slate-800/80 border border-slate-800/90 transition-colors cursor-pointer"
                    >
                      <div className="text-xs font-medium text-slate-100">{preset.label}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                        {preset.summary}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Active Confluence Modules */}
              <div className="space-y-2 pt-4 border-t border-slate-800">
                <div className="text-xs font-medium text-slate-400 mb-2">
                  Active EA Modules
                </div>
                {(
                  [
                    ['requireCandleCloseConfirm', '21/50 MA Candle Close Confirm'],
                    ['exitOnFastMACross', '21 MA Cross Close (Profit/Loss)'],
                    ['instantFlipOn21MACross', 'Instant Flip on 21 MA Close'],
                    ['enableSMC', 'SMC Engine (BOS + OB + FVG)'],
                    ['enableFakeoutFilter', 'S/R Fake Breakout Guard'],
                    ['enableVWAP', 'Session VWAP Bands'],
                    ['enableVolumeProfile', 'Volume Profile (POC / VA)'],
                    ['enableADXFilter', 'ADX & ATR Noise Filter'],
                    ['enablePartialTP', 'Partial TP + Auto Break-Even'],
                    ['enableTrailingStop', 'Dynamic Trailing SL'],
                    ['enableTrailingTP', 'Dynamic Trailing TP (Expanding)'],
                    ['enableSMSWebhook', 'SMS & Push Trade Alerts'],
                  ] as [keyof EAConfig, string][]
                ).map(([key, label]) => {
                  const active = Boolean(config[key]);
                  return (
                    <label
                      key={key}
                      className="flex items-center justify-between gap-2 py-1.5 text-xs text-slate-300 cursor-pointer hover:text-white"
                    >
                      <span>{label}</span>
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={(e) => updateConfig({ [key]: e.target.checked })}
                        className="accent-emerald-500 h-4 w-4 rounded cursor-pointer"
                      />
                    </label>
                  );
                })}
              </div>

              {/* Quick Risk & MA Parameters */}
              <div className="space-y-3 pt-4 border-t border-slate-800">
                <div className="text-xs font-medium text-slate-400">Quick Risk Controls</div>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block">
                    <span className="text-[11px] text-slate-400">Risk %</span>
                    <input
                      type="number"
                      step={0.25}
                      min={0.25}
                      max={5}
                      value={config.riskPercent}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (!Number.isNaN(v)) updateConfig({ riskPercent: v });
                      }}
                      className="mt-1 w-full bg-[#0B0F17] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-100"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-slate-400">Target R:R</span>
                    <input
                      type="number"
                      step={0.1}
                      min={1}
                      max={6}
                      value={config.tpRiskReward}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (!Number.isNaN(v)) updateConfig({ tpRiskReward: v });
                      }}
                      className="mt-1 w-full bg-[#0B0F17] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-100"
                    />
                  </label>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('parameters')}
                  className="w-full py-2 text-xs font-medium text-slate-200 hover:text-white bg-slate-800/80 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  Open All 42 Parameters
                </button>
              </div>
            </aside>

            {/* Right Main Viewport */}
            <div className="lg:col-span-9 space-y-6">
              {/* Clean 5-Column Unboxed Performance Strip */}
              <section
                aria-label="Simulated backtest summary"
                className="bg-[#111827] border border-slate-800 rounded-xl grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-800"
              >
                <div className="p-4">
                  <div className="text-xs text-slate-400">Simulated Net Return</div>
                  <div
                    className={`mt-1 text-xl font-mono font-semibold tabular-nums ${
                      m.netPnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {m.netReturnPct >= 0 ? '+' : ''}
                    {m.netReturnPct.toFixed(2)}%
                  </div>
                  <div className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                    {m.netPnlUsd >= 0 ? '+' : ''}${m.netPnlUsd.toLocaleString()} on $10k
                  </div>
                </div>

                <div className="p-4">
                  <div className="text-xs text-slate-400">Win Rate</div>
                  <div className="mt-1 text-xl font-mono font-semibold tabular-nums text-slate-100">
                    {m.winRate.toFixed(1)}%
                  </div>
                  <div className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                    {m.wins}W · {m.losses}L ({m.totalTrades} trades)
                  </div>
                </div>

                <div className="p-4">
                  <div className="text-xs text-slate-400">Profit Factor</div>
                  <div className="mt-1 text-xl font-mono font-semibold tabular-nums text-slate-100">
                    {m.profitFactor.toFixed(2)}
                  </div>
                  <div className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                    Avg {m.avgRMultiple >= 0 ? '+' : ''}
                    {m.avgRMultiple.toFixed(2)}R / trade
                  </div>
                </div>

                <div className="p-4">
                  <div className="text-xs text-slate-400">Max Drawdown</div>
                  <div className="mt-1 text-xl font-mono font-semibold tabular-nums text-amber-400">
                    {m.maxDrawdownPct.toFixed(2)}%
                  </div>
                  <div className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                    Daily cap {config.maxDailyLossPct.toFixed(1)}%
                  </div>
                </div>

                <div className="p-4 col-span-2 sm:col-span-1">
                  <div className="text-xs text-slate-400">Noise Filtered</div>
                  <div className="mt-1 text-xl font-mono font-semibold tabular-nums text-sky-400">
                    {m.filteredSignals}
                  </div>
                  <div className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                    {m.maCrossExits} MA21 exits · {m.partialTpCount} partials
                  </div>
                </div>
              </section>

              {/* Focal Anchor: Interactive Canvas Strategy Chart */}
              <StrategyChart
                profile={activeProfile}
                config={config}
                simulation={simulation}
                selectedTradeId={selectedTradeId}
                onSelectTrade={setSelectedTradeId}
              />

              {/* Live SMS Alert Strip for Selected Trade */}
              <div className="bg-[#111827] border border-slate-800 rounded-xl px-4 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs text-slate-400">
                    SMS & Push Alert Preview · Recipient {config.smsRecipientPhone} ·{' '}
                    {config.enableSMSWebhook ? 'Webhook Active' : 'Webhook Paused'}
                  </div>
                  <div className="font-mono text-xs text-emerald-300 mt-1 truncate">
                    {activeTrade
                      ? activeTrade.smsPreview
                      : `[${config.eaName}] Waiting for valid 21/50 MA + SMC signal on ${activeProfile.symbol} (${activeProfile.timeframe})`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('code')}
                  className="px-3 py-1.5 text-xs font-medium text-slate-200 hover:text-white bg-slate-800/80 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Inspect MQL5 Alert Code
                </button>
              </div>

              {/* Simulated Trade Execution Ledger */}
              <section className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100">
                      Simulated Execution Ledger
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Click any trade row to highlight its entry, stop loss, and target zone on the chart.
                    </p>
                  </div>

                  {/* Interactive Filter Segmented Control */}
                  <div className="flex items-center gap-1 p-1 bg-[#0B0F17] border border-slate-800 rounded-lg">
                    {(
                      [
                        ['all', `All (${simulation.trades.length})`],
                        ['wins', `Wins (${m.wins})`],
                        ['losses', `Losses (${m.losses})`],
                        ['ma21', `21 MA Exits (${m.maCrossExits})`],
                      ] as [TradeFilter, string][]
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setTradeFilter(key)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          tradeFilter === key
                            ? 'bg-slate-800 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredTrades.length === 0 ? (
                  <div className="p-8 text-center">
                    <p className="text-sm text-slate-300">
                      No trades matched the current filter combination on {activeProfile.symbol}.
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Relax the ADX threshold, disable strict FVG/OB filtering, or switch presets to view more setups.
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        updateConfig(STRATEGY_PRESETS[0].patch, 'Restored Balanced SMC preset')
                      }
                      className="mt-4 px-3.5 py-2 text-xs font-medium text-slate-950 bg-emerald-500 hover:bg-emerald-400 rounded-lg transition-colors cursor-pointer"
                    >
                      Restore Balanced Preset
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400 bg-[#0E1420]">
                          <th className="py-2.5 px-4">ID</th>
                          <th className="py-2.5 px-3">Type</th>
                          <th className="py-2.5 px-3">Entry Time</th>
                          <th className="py-2.5 px-3 text-right">Entry</th>
                          <th className="py-2.5 px-3 text-right">Exit</th>
                          <th className="py-2.5 px-3">Exit Reason</th>
                          <th className="py-2.5 px-3">Confluence</th>
                          <th className="py-2.5 px-3 text-right">R-Mult</th>
                          <th className="py-2.5 px-4 text-right">P&L (USD)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70 text-xs">
                        {filteredTrades.map((t) => {
                          const isSel = selectedTradeId === t.id;
                          return (
                            <tr
                              key={t.id}
                              onClick={() => setSelectedTradeId(isSel ? null : t.id)}
                              className={`cursor-pointer transition-colors ${
                                isSel ? 'bg-slate-800/70' : 'hover:bg-slate-800/35'
                              }`}
                            >
                              <td className="py-2.5 px-4 font-mono tabular-nums text-slate-400">
                                #{t.id}
                              </td>
                              <td
                                className={`py-2.5 px-3 font-mono font-semibold ${
                                  t.direction === 'BUY' ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                {t.direction}
                              </td>
                              <td className="py-2.5 px-3 font-mono tabular-nums text-slate-300 whitespace-nowrap">
                                {t.entryTime}
                              </td>
                              <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-200">
                                {t.entryPrice.toFixed(activeProfile.decimals)}
                              </td>
                              <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-200">
                                {t.exitPrice.toFixed(activeProfile.decimals)}
                              </td>
                              <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">
                                {t.exitReason}
                              </td>
                              <td className="py-2.5 px-3 text-slate-400 max-w-[200px] truncate">
                                {t.confluences.join(' · ')}
                              </td>
                              <td
                                className={`py-2.5 px-3 font-mono tabular-nums text-right ${
                                  t.rMultiple >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                {t.rMultiple >= 0 ? '+' : ''}
                                {t.rMultiple.toFixed(2)}R
                              </td>
                              <td
                                className={`py-2.5 px-4 font-mono tabular-nums font-medium text-right ${
                                  t.pnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                {t.pnlUsd >= 0 ? '+' : ''}${t.pnlUsd.toFixed(2)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {activeTab === 'parameters' && (
          <ParameterConfigurator
            config={config}
            onChange={(patch) => updateConfig(patch)}
            onReset={() => updateConfig(DEFAULT_EA_CONFIG, 'Reset EA parameters to default')}
          />
        )}

        {activeTab === 'code' && (
          <Mql5CodeStudio
            config={config}
            profile={activeProfile}
            sampleTrade={activeTrade}
            onDownloadMQ5={handleDownloadMQ5}
          />
        )}

        {activeTab === 'advisor' && (
          <RiskRewardAdvisor
            config={config}
            metrics={simulation.metrics}
            onApplySuggestion={(patch) =>
              updateConfig(patch, 'Applied optimization settings to EA')
            }
          />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-800/80 py-4 mt-8">
        <div className="max-w-[1480px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            QuantForge MT5 · Universal Chart & Timeframe MQL5 Expert Advisor Builder
          </span>
          <span>
            Always verify EA behavior in MT5 Strategy Tester and on a Demo account before live execution.
          </span>
        </div>
      </footer>

      {/* Subtle Action Feedback Toast */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 bg-[#161F2E] border border-emerald-500/40 text-slate-100 text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
