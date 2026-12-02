export type MAMethod = 'MODE_EMA' | 'MODE_SMA' | 'MODE_SMMA' | 'MODE_LWMA';
export type LotMode = 'RISK_PERCENT' | 'FIXED_LOT';
export type SLMode = 'ATR_DYNAMIC' | 'FIXED_PIPS' | 'STRUCTURE_OB';
export type TPMode = 'RISK_REWARD' | 'FIXED_PIPS' | 'POC_SR_TARGET';
export type TrailingMode = 'FIXED_PIPS' | 'ATR_TRAIL' | 'MA21_TRAIL';
export type FakeoutPolicy = 'FILTER_TRAP' | 'SWEEP_REVERSAL_BOOST';
export type EntryTriggerMode = 'MA21_50_TREND' | 'MA21_DIRECT_CROSS';

export interface EAConfig {
  eaName: string;
  magicNumber: number;
  // Moving Average & Crossover Core
  fastMAPeriod: number;
  slowMAPeriod: number;
  maMethod: MAMethod;
  entryTriggerMode: EntryTriggerMode;
  requireCandleCloseConfirm: boolean;
  exitOnFastMACross: boolean;
  instantFlipOn21MACross: boolean;
  rearmCooldownBars: number;

  // Smart Money Concepts (SMC)
  enableSMC: boolean;
  requireBOS: boolean;
  bosLookback: number;
  enableOrderBlock: boolean;
  obMaxDistanceATR: number;
  enableFVG: boolean;
  fvgMinPoints: number;
  enableSRZones: boolean;
  srLookback: number;
  enableFakeoutFilter: boolean;
  fakeoutPolicy: FakeoutPolicy;

  // Volume Profile & VWAP
  enableVWAP: boolean;
  vwapMaxStdDev: number;
  enableVolumeProfile: boolean;
  vpLookbackBars: number;
  vpBins: number;
  vpAvoidLowVolume: boolean;

  // Custom Noise Filters
  enableADXFilter: boolean;
  adxPeriod: number;
  adxMinThreshold: number;
  enableATRFilter: boolean;
  atrPeriod: number;
  atrMinRatio: number;
  atrMaxRatio: number;
  enableBodyEfficiency: boolean;
  minBodyEfficiencyPct: number;
  maxSpreadPoints: number;
  useSessionFilter: boolean;
  sessionStartHour: number;
  sessionEndHour: number;

  // Risk Management & Trade Execution
  lotMode: LotMode;
  fixedLotSize: number;
  riskPercent: number;
  slMode: SLMode;
  slFixedPips: number;
  slATRMultiplier: number;
  tpMode: TPMode;
  tpRiskReward: number;
  tpFixedPips: number;
  enablePartialTP: boolean;
  partialTPTriggerR: number;
  partialTPClosePct: number;
  moveSLToBreakEven: boolean;
  breakEvenLockPips: number;
  enableTrailingStop: boolean;
  trailingMode: TrailingMode;
  trailingStartPips: number;
  trailingDistancePips: number;
  trailingStepPips: number;
  enableTrailingTP: boolean;
  trailingTPTriggerPct: number;
  trailingTPStepPips: number;
  maxDailyLossPct: number;
  maxTradesPerDay: number;

  // SMS, Push & Alert Notifications
  enablePushNotification: boolean;
  enableSMSWebhook: boolean;
  smsWebhookUrl: string;
  smsRecipientPhone: string;
  smsApiKeyHeader: string;
  enableEmailAlert: boolean;
  alertOnOpen: boolean;
  alertOnPartial: boolean;
  alertOnMACrossExit: boolean;
}

export interface SymbolProfile {
  id: string;
  symbol: string;
  name: string;
  timeframe: string;
  basePrice: number;
  pipSize: number;
  decimals: number;
  volatility: number;
  seed: number;
}

export interface Candle {
  index: number;
  timeLabel: string;
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  fastMA: number;
  slowMA: number;
  vwap: number;
  vwapUpper: number;
  vwapLower: number;
  atr: number;
  adx: number;
  bodyEfficiency: number;
}

export interface OrderBlockZone {
  id: string;
  type: 'BULLISH' | 'BEARISH';
  startIndex: number;
  endIndex: number;
  top: number;
  bottom: number;
  mitigated: boolean;
}

export interface FVGZone {
  id: string;
  type: 'BULLISH' | 'BEARISH';
  startIndex: number;
  endIndex: number;
  top: number;
  bottom: number;
}

export interface BOSMarker {
  index: number;
  fromIndex: number;
  price: number;
  direction: 'BULLISH' | 'BEARISH';
  label: 'BOS' | 'CHoCH';
}

export interface FakeoutMarker {
  index: number;
  price: number;
  type: 'BULL_TRAP' | 'BEAR_TRAP';
}

export interface SRLevel {
  price: number;
  type: 'RESISTANCE' | 'SUPPORT';
  touches: number;
}

export interface VolumeProfileBin {
  priceLow: number;
  priceHigh: number;
  priceMid: number;
  volume: number;
  buyVolume: number;
  sellVolume: number;
  inValueArea: boolean;
  isPOC: boolean;
}

export interface VolumeProfileSummary {
  bins: VolumeProfileBin[];
  poc: number;
  vah: number;
  val: number;
  maxBinVolume: number;
}

export interface SimulatedTrade {
  id: number;
  direction: 'BUY' | 'SELL';
  entryIndex: number;
  exitIndex: number;
  entryTime: string;
  exitTime: string;
  entryPrice: number;
  exitPrice: number;
  initialSL: number;
  tp1Price: number;
  tp2Price: number;
  partialClosed: boolean;
  exitReason:
    | 'TP2 Target'
    | 'Partial + Trailing SL'
    | '21 MA Cross Exit (Profit)'
    | '21 MA Cross Exit (Loss)'
    | 'Stop Loss'
    | 'Break-Even Stop';
  pips: number;
  rMultiple: number;
  pnlUsd: number;
  confluences: string[];
  smsPreview: string;
}

export interface BacktestMetrics {
  totalTrades: number;
  wins: number;
  losses: number;
  winRate: number;
  netPnlUsd: number;
  netReturnPct: number;
  profitFactor: number;
  maxDrawdownPct: number;
  avgRMultiple: number;
  expectancyR: number;
  maCrossExits: number;
  partialTpCount: number;
  filteredSignals: number;
  equityCurve: { index: number; equity: number }[];
}

export interface SimulationOutput {
  candles: Candle[];
  orderBlocks: OrderBlockZone[];
  fvgs: FVGZone[];
  bosMarkers: BOSMarker[];
  fakeouts: FakeoutMarker[];
  srLevels: SRLevel[];
  volumeProfile: VolumeProfileSummary;
  trades: SimulatedTrade[];
  metrics: BacktestMetrics;
}

export const SYMBOLS: SymbolProfile[] = [
  {
    id: 'xauusd-m15',
    symbol: 'XAUUSD',
    name: 'Gold Spot vs USD',
    timeframe: 'M15',
    basePrice: 2642.5,
    pipSize: 0.1,
    decimals: 2,
    volatility: 3.4,
    seed: 1042,
  },
  {
    id: 'eurusd-h1',
    symbol: 'EURUSD',
    name: 'Euro vs US Dollar',
    timeframe: 'H1',
    basePrice: 1.0865,
    pipSize: 0.0001,
    decimals: 5,
    volatility: 0.0014,
    seed: 2089,
  },
  {
    id: 'gbpusd-m5',
    symbol: 'GBPUSD',
    name: 'British Pound vs USD',
    timeframe: 'M5',
    basePrice: 1.2742,
    pipSize: 0.0001,
    decimals: 5,
    volatility: 0.00085,
    seed: 3317,
  },
  {
    id: 'us30-m15',
    symbol: 'US30',
    name: 'Dow Jones 30 Index',
    timeframe: 'M15',
    basePrice: 43850,
    pipSize: 1.0,
    decimals: 1,
    volatility: 48,
    seed: 4491,
  },
  {
    id: 'btcusd-h4',
    symbol: 'BTCUSD',
    name: 'Bitcoin vs US Dollar',
    timeframe: 'H4',
    basePrice: 91450,
    pipSize: 1.0,
    decimals: 1,
    volatility: 420,
    seed: 5712,
  },
];

export const DEFAULT_EA_CONFIG: EAConfig = {
  eaName: 'QuantForge_SMC_MA21_50_Pro',
  magicNumber: 20262150,

  fastMAPeriod: 21,
  slowMAPeriod: 50,
  maMethod: 'MODE_EMA',
  entryTriggerMode: 'MA21_50_TREND',
  requireCandleCloseConfirm: true,
  exitOnFastMACross: true,
  instantFlipOn21MACross: false,
  rearmCooldownBars: 1,

  enableSMC: true,
  requireBOS: true,
  bosLookback: 8,
  enableOrderBlock: true,
  obMaxDistanceATR: 2.2,
  enableFVG: true,
  fvgMinPoints: 30,
  enableSRZones: true,
  srLookback: 40,
  enableFakeoutFilter: true,
  fakeoutPolicy: 'FILTER_TRAP',

  enableVWAP: true,
  vwapMaxStdDev: 1.8,
  enableVolumeProfile: true,
  vpLookbackBars: 96,
  vpBins: 24,
  vpAvoidLowVolume: true,

  enableADXFilter: true,
  adxPeriod: 14,
  adxMinThreshold: 20,
  enableATRFilter: true,
  atrPeriod: 14,
  atrMinRatio: 0.65,
  atrMaxRatio: 2.4,
  enableBodyEfficiency: true,
  minBodyEfficiencyPct: 45,
  maxSpreadPoints: 35,
  useSessionFilter: true,
  sessionStartHour: 7,
  sessionEndHour: 20,

  lotMode: 'RISK_PERCENT',
  fixedLotSize: 0.1,
  riskPercent: 1.0,
  slMode: 'ATR_DYNAMIC',
  slFixedPips: 25,
  slATRMultiplier: 1.5,
  tpMode: 'RISK_REWARD',
  tpRiskReward: 2.5,
  tpFixedPips: 65,
  enablePartialTP: true,
  partialTPTriggerR: 1.2,
  partialTPClosePct: 50,
  moveSLToBreakEven: true,
  breakEvenLockPips: 3,
  enableTrailingStop: true,
  trailingMode: 'ATR_TRAIL',
  trailingStartPips: 18,
  trailingDistancePips: 14,
  trailingStepPips: 4,
  enableTrailingTP: true,
  trailingTPTriggerPct: 75,
  trailingTPStepPips: 25,
  maxDailyLossPct: 3.0,
  maxTradesPerDay: 6,

  enablePushNotification: true,
  enableSMSWebhook: true,
  smsWebhookUrl: 'https://api.twilio.com/2010-04-01/Accounts/YOUR_SID/Messages.json',
  smsRecipientPhone: '+8801700000000',
  smsApiKeyHeader: 'Basic YOUR_BASE64_AUTH_TOKEN',
  enableEmailAlert: false,
  alertOnOpen: true,
  alertOnPartial: true,
  alertOnMACrossExit: true,
};

export interface StrategyPreset {
  id: string;
  label: string;
  summary: string;
  patch: Partial<EAConfig>;
}

export const STRATEGY_PRESETS: StrategyPreset[] = [
  {
    id: 'balanced-smc',
    label: 'Balanced SMC + 21/50',
    summary: 'Full SMC, VWAP & Volume Profile confluence with 1:2.5 R:R and 50% partial TP.',
    patch: { ...DEFAULT_EA_CONFIG },
  },
  {
    id: 'gold-scalper',
    label: 'XAUUSD Active M5/M15',
    summary: 'Tighter ATR trailing, 21 MA cross exit protection, and fake breakout filtering.',
    patch: {
      fastMAPeriod: 21,
      slowMAPeriod: 50,
      requireBOS: true,
      enableOrderBlock: true,
      enableFVG: true,
      enableFakeoutFilter: true,
      enableVWAP: true,
      enableVolumeProfile: true,
      adxMinThreshold: 22,
      riskPercent: 0.75,
      slMode: 'ATR_DYNAMIC',
      slATRMultiplier: 1.35,
      tpRiskReward: 2.2,
      enablePartialTP: true,
      partialTPTriggerR: 1.0,
      partialTPClosePct: 50,
      enableTrailingStop: true,
      trailingMode: 'MA21_TRAIL',
      exitOnFastMACross: true,
    },
  },
  {
    id: 'swing-structure',
    label: 'H1/H4 Swing Structure',
    summary: 'Higher 1:3.2 reward target anchored on structure stops and institutional OB/FVG.',
    patch: {
      fastMAPeriod: 21,
      slowMAPeriod: 50,
      requireBOS: true,
      bosLookback: 10,
      enableOrderBlock: true,
      enableFVG: true,
      enableVWAP: true,
      enableVolumeProfile: true,
      adxMinThreshold: 18,
      riskPercent: 1.0,
      slMode: 'STRUCTURE_OB',
      tpRiskReward: 3.2,
      enablePartialTP: true,
      partialTPTriggerR: 1.5,
      partialTPClosePct: 40,
      enableTrailingStop: true,
      trailingMode: 'ATR_TRAIL',
      exitOnFastMACross: true,
    },
  },
  {
    id: 'pure-ma-flow',
    label: 'Fast 21/50 Crossover',
    summary: 'High-frequency MA crossover + candle confirmation with VWAP & ADX noise guard.',
    patch: {
      enableSMC: false,
      requireBOS: false,
      enableOrderBlock: false,
      enableFVG: false,
      enableFakeoutFilter: true,
      enableVWAP: true,
      enableVolumeProfile: false,
      enableADXFilter: true,
      adxMinThreshold: 18,
      tpRiskReward: 2.0,
      exitOnFastMACross: true,
    },
  },
];
