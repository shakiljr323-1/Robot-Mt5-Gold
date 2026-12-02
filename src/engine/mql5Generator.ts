import { EAConfig } from '../types/ea';

export function generateMQL5Source(cfg: EAConfig): string {
  const slModeEnum =
    cfg.slMode === 'ATR_DYNAMIC'
      ? 'SL_ATR_DYNAMIC'
      : cfg.slMode === 'STRUCTURE_OB'
      ? 'SL_STRUCTURE_OB'
      : 'SL_FIXED_PIPS';

  const tpModeEnum =
    cfg.tpMode === 'RISK_REWARD'
      ? 'TP_RISK_REWARD'
      : cfg.tpMode === 'POC_SR_TARGET'
      ? 'TP_POC_SR_TARGET'
      : 'TP_FIXED_PIPS';

  const trailModeEnum =
    cfg.trailingMode === 'ATR_TRAIL'
      ? 'TRAIL_ATR'
      : cfg.trailingMode === 'MA21_TRAIL'
      ? 'TRAIL_MA21'
      : 'TRAIL_FIXED_PIPS';

  const lotModeEnum =
    cfg.lotMode === 'RISK_PERCENT' ? 'LOT_RISK_PERCENT' : 'LOT_FIXED';

  const fakeoutEnum =
    cfg.fakeoutPolicy === 'FILTER_TRAP'
      ? 'FAKEOUT_FILTER_TRAP'
      : 'FAKEOUT_SWEEP_BOOST';

  const entryModeEnum =
    cfg.entryTriggerMode === 'MA21_DIRECT_CROSS'
      ? 'ENTRY_MA21_DIRECT_CROSS'
      : 'ENTRY_MA21_50_TREND';

  return `//+------------------------------------------------------------------+
//|                                   ${cfg.eaName}.mq5 |
//|   Universal Multi-Timeframe SMC + 21/50 MA + VWAP + VP EA        |
//|   Runs on ANY Symbol (_Symbol) & ANY Timeframe (PERIOD_CURRENT)  |
//+------------------------------------------------------------------+
#property copyright "QuantForge MT5 Strategy Engine"
#property version   "1.00"
#property strict

#include <Trade\\Trade.mqh>
#include <Trade\\PositionInfo.mqh>

CTrade         trade;
CPositionInfo  posInfo;

//--- Enumerations
enum ENUM_LOT_MODE      { LOT_RISK_PERCENT = 0, LOT_FIXED = 1 };
enum ENUM_SL_MODE       { SL_ATR_DYNAMIC = 0, SL_FIXED_PIPS = 1, SL_STRUCTURE_OB = 2 };
enum ENUM_TP_MODE       { TP_RISK_REWARD = 0, TP_FIXED_PIPS = 1, TP_POC_SR_TARGET = 2 };
enum ENUM_TRAIL_MODE    { TRAIL_FIXED_PIPS = 0, TRAIL_ATR = 1, TRAIL_MA21 = 2 };
enum ENUM_FAKEOUT_MODE  { FAKEOUT_FILTER_TRAP = 0, FAKEOUT_SWEEP_BOOST = 1 };
enum ENUM_ENTRY_MODE    { ENTRY_MA21_50_TREND = 0, ENTRY_MA21_DIRECT_CROSS = 1 };

//==================================================================//
// 1. CORE IDENTIFICATION & MOVING AVERAGE ENGINE (21 / 50 CROSS)   //
//==================================================================//
input group "=== 1. Moving Average & Entry Core ==="
input ulong            InpMagicNumber            = ${cfg.magicNumber};
input int              InpFastMAPeriod           = ${cfg.fastMAPeriod};         // Fast MA Period (Default 21)
input int              InpSlowMAPeriod           = ${cfg.slowMAPeriod};         // Slow MA Period (Default 50)
input ENUM_MA_METHOD   InpMAMethod               = ${cfg.maMethod};             // MA Smoothing Method
input ENUM_ENTRY_MODE  InpEntryTriggerMode       = ${entryModeEnum};            // 21/50 Trend or Direct 21 MA Candle Cross
input bool             InpCandleCloseConfirm     = ${cfg.requireCandleCloseConfirm}; // Require Candle Open/Close Confirmation
input bool             InpExitOnFastMACross      = ${cfg.exitOnFastMACross};    // Auto-Close Profit/Loss on Opposite 21 MA Candle Close
input bool             InpInstantFlipOn21MACross = ${cfg.instantFlipOn21MACross}; // Allow Immediate Next-Step Entry on 21 MA Close Flip
input int              InpRearmCooldownBars      = ${cfg.rearmCooldownBars};    // Wait Bars Before Next Trade Step (when Instant Flip = false)

//==================================================================//
// 2. SMART MONEY CONCEPTS (BOS, ORDER BLOCK, FVG, S/R, FAKEOUT)    //
//==================================================================//
input group "=== 2. Smart Money Concepts (SMC) ==="
input bool             InpEnableSMC              = ${cfg.enableSMC};
input bool             InpRequireBOS             = ${cfg.requireBOS};           // Require Market Structure Break (BOS/CHoCH)
input int              InpBOSLookback            = ${cfg.bosLookback};          // Fractal Swing Lookback
input bool             InpEnableOrderBlock       = ${cfg.enableOrderBlock};     // Detect & Validate Order Blocks
input double           InpOBMaxDistanceATR       = ${cfg.obMaxDistanceATR.toFixed(2)}; // Max OB Distance (x ATR)
input bool             InpEnableFVG              = ${cfg.enableFVG};            // Fair Value Gap (3-Candle Imbalance)
input int              InpFVGMinPoints           = ${cfg.fvgMinPoints};         // Minimum FVG Size (Points)
input bool             InpEnableSRZones          = ${cfg.enableSRZones};        // Dynamic Support & Resistance Zones
input int              InpSRLookback             = ${cfg.srLookback};           // S/R Lookback Bars
input bool             InpEnableFakeoutFilter    = ${cfg.enableFakeoutFilter};  // Detect Liquidity Sweeps / Fake Breakouts
input ENUM_FAKEOUT_MODE InpFakeoutPolicy         = ${fakeoutEnum};

//==================================================================//
// 3. VOLUME PROFILE (POC/VAH/VAL) & SESSION VWAP                   //
//==================================================================//
input group "=== 3. Volume Profile & VWAP ==="
input bool             InpEnableVWAP             = ${cfg.enableVWAP};           // Session Anchored VWAP Filter
input double           InpVWAPMaxStdDev          = ${cfg.vwapMaxStdDev.toFixed(2)}; // Max StdDev Band Extension
input bool             InpEnableVolumeProfile    = ${cfg.enableVolumeProfile};  // Tick Volume Profile (POC / VAH / VAL)
input int              InpVPLookbackBars         = ${cfg.vpLookbackBars};       // Volume Profile Lookback Bars
input int              InpVPBins                 = ${cfg.vpBins};               // Histogram Price Buckets
input bool             InpVPAvoidLowVolume       = ${cfg.vpAvoidLowVolume};     // Avoid Low-Volume Nodes Outside Value Area

//==================================================================//
// 4. CUSTOM NOISE FILTERS (ADX, ATR, EFFICIENCY, SPREAD, SESSION)  //
//==================================================================//
input group "=== 4. Custom Noise & Regime Filters ==="
input bool             InpEnableADXFilter        = ${cfg.enableADXFilter};
input int              InpADXPeriod              = ${cfg.adxPeriod};
input double           InpADXMinThreshold        = ${cfg.adxMinThreshold.toFixed(1)}; // Min ADX to Filter Choppy Markets
input bool             InpEnableATRFilter        = ${cfg.enableATRFilter};
input int              InpATRPeriod              = ${cfg.atrPeriod};
input double           InpATRMinRatio            = ${cfg.atrMinRatio.toFixed(2)}; // Min ATR vs 50-Bar Avg
input double           InpATRMaxRatio            = ${cfg.atrMaxRatio.toFixed(2)}; // Max ATR vs 50-Bar Avg
input bool             InpEnableBodyEfficiency   = ${cfg.enableBodyEfficiency};
input double           InpMinBodyEfficiencyPct   = ${cfg.minBodyEfficiencyPct.toFixed(1)}; // Min Candle Body/Range %
input int              InpMaxSpreadPoints        = ${cfg.maxSpreadPoints};      // Max Allowed Spread (Points)
input bool             InpUseSessionFilter       = ${cfg.useSessionFilter};
input int              InpSessionStartHour       = ${cfg.sessionStartHour};     // Server Hour Start
input int              InpSessionEndHour         = ${cfg.sessionEndHour};       // Server Hour End

//==================================================================//
// 5. RISK MANAGEMENT (SL, TP, PARTIAL TP, BREAK-EVEN, TRAILING)    //
//==================================================================//
input group "=== 5. Risk Management & Trade Scaling ==="
input ENUM_LOT_MODE    InpLotMode                = ${lotModeEnum};
input double           InpFixedLot               = ${cfg.fixedLotSize.toFixed(2)};
input double           InpRiskPercent            = ${cfg.riskPercent.toFixed(2)}; // Risk % Per Trade
input ENUM_SL_MODE     InpSLMode                 = ${slModeEnum};
input double           InpSLFixedPips            = ${cfg.slFixedPips.toFixed(1)};
input double           InpSLATRMultiplier        = ${cfg.slATRMultiplier.toFixed(2)};
input ENUM_TP_MODE     InpTPMode                 = ${tpModeEnum};
input double           InpTPRiskReward           = ${cfg.tpRiskReward.toFixed(2)}; // Risk-to-Reward Ratio
input double           InpTPFixedPips            = ${cfg.tpFixedPips.toFixed(1)};
input bool             InpEnablePartialTP        = ${cfg.enablePartialTP};
input double           InpPartialTPTriggerR      = ${cfg.partialTPTriggerR.toFixed(2)}; // Partial TP Trigger (in R)
input double           InpPartialTPClosePct      = ${cfg.partialTPClosePct.toFixed(1)}; // % of Volume to Close at TP1
input bool             InpMoveSLToBreakEven      = ${cfg.moveSLToBreakEven};
input double           InpBreakEvenLockPips      = ${cfg.breakEvenLockPips.toFixed(1)};
input bool             InpEnableTrailingStop     = ${cfg.enableTrailingStop};
input ENUM_TRAIL_MODE  InpTrailingMode           = ${trailModeEnum};
input double           InpTrailingStartPips      = ${cfg.trailingStartPips.toFixed(1)};
input double           InpTrailingDistancePips   = ${cfg.trailingDistancePips.toFixed(1)};
input double           InpTrailingStepPips       = ${cfg.trailingStepPips.toFixed(1)};
input bool             InpEnableTrailingTP       = ${cfg.enableTrailingTP};     // Dynamically Expand TP as Trend Continues
input double           InpTrailingTPTriggerPct   = ${cfg.trailingTPTriggerPct.toFixed(1)}; // Extend TP When Price Reaches % of TP Distance
input double           InpTrailingTPStepPips     = ${cfg.trailingTPStepPips.toFixed(1)};   // TP Expansion Step (Pips)
input double           InpMaxDailyLossPct        = ${cfg.maxDailyLossPct.toFixed(2)}; // Daily Equity Drawdown Stop %
input int              InpMaxTradesPerDay        = ${cfg.maxTradesPerDay};

//==================================================================//
// 6. SMS, PUSH & EMAIL ALERT NOTIFICATIONS                         //
//==================================================================//
input group "=== 6. SMS & Mobile Alerts ==="
input bool             InpEnablePushAlert        = ${cfg.enablePushNotification}; // MT5 Mobile Push (SendNotification)
input bool             InpEnableSMSWebhook       = ${cfg.enableSMSWebhook};       // External SMS Gateway via WebRequest
input string           InpSMSWebhookURL          = "${cfg.smsWebhookUrl}";
input string           InpSMSPhoneNumber         = "${cfg.smsRecipientPhone}";
input string           InpSMSAuthHeader          = "${cfg.smsApiKeyHeader}";
input bool             InpEnableEmailAlert       = ${cfg.enableEmailAlert};
input bool             InpAlertOnOpen            = ${cfg.alertOnOpen};
input bool             InpAlertOnPartial         = ${cfg.alertOnPartial};
input bool             InpAlertOnMACrossExit     = ${cfg.alertOnMACrossExit};

//--- Global Indicator Handles & State
int      hFastMA      = INVALID_HANDLE;
int      hSlowMA      = INVALID_HANDLE;
int      hATR         = INVALID_HANDLE;
int      hADX         = INVALID_HANDLE;
datetime lastBarTime  = 0;
datetime cooldownTime = 0;
double   dayStartBal  = 0.0;
int      dayTradeCnt  = 0;
int      lastTradeDay = -1;
ulong    partialDoneTicket = 0;

struct VolumeProfileData {
   double poc;
   double vah;
   double val;
};

struct VWAPData {
   double vwap;
   double upperBand;
   double lowerBand;
};

//+------------------------------------------------------------------+
//| Helper: Pip value in Price Points for 3/5-digit & Gold/Indices   |
//+------------------------------------------------------------------+
double PipSize() {
   int digits = (int)SymbolInfoInteger(_Symbol, SYMBOL_DIGITS);
   double pt  = SymbolInfoDouble(_Symbol, SYMBOL_POINT);
   if(digits == 3 || digits == 5) return pt * 10.0;
   if(digits == 2 && StringFind(_Symbol, "XAU") >= 0) return 0.10;
   return pt;
}

//+------------------------------------------------------------------+
//| Expert Initialization                                            |
//+------------------------------------------------------------------+
int OnInit() {
   trade.SetExpertMagicNumber(InpMagicNumber);
   trade.SetDeviationInPoints(20);
   trade.SetTypeFillingBySymbol(_Symbol);

   hFastMA = iMA(_Symbol, PERIOD_CURRENT, InpFastMAPeriod, 0, InpMAMethod, PRICE_CLOSE);
   hSlowMA = iMA(_Symbol, PERIOD_CURRENT, InpSlowMAPeriod, 0, InpMAMethod, PRICE_CLOSE);
   hATR    = iATR(_Symbol, PERIOD_CURRENT, InpATRPeriod);
   hADX    = iADX(_Symbol, PERIOD_CURRENT, InpADXPeriod);

   if(hFastMA == INVALID_HANDLE || hSlowMA == INVALID_HANDLE ||
      hATR == INVALID_HANDLE || hADX == INVALID_HANDLE) {
      Print("Error initializing indicator handles on ", _Symbol);
      return(INIT_FAILED);
   }

   dayStartBal = AccountInfoDouble(ACCOUNT_BALANCE);
   MqlDateTime dt;
   TimeCurrent(dt);
   lastTradeDay = dt.day_of_year;

   PrintFormat("%s initialized on %s (%s) | Magic: %I64u",
               "${cfg.eaName}", _Symbol, EnumToString(_Period), InpMagicNumber);
   return(INIT_SUCCEEDED);
}

//+------------------------------------------------------------------+
//| Expert Deinitialization                                          |
//+------------------------------------------------------------------+
void OnDeinit(const int reason) {
   if(hFastMA != INVALID_HANDLE) IndicatorRelease(hFastMA);
   if(hSlowMA != INVALID_HANDLE) IndicatorRelease(hSlowMA);
   if(hATR != INVALID_HANDLE)    IndicatorRelease(hATR);
   if(hADX != INVALID_HANDLE)    IndicatorRelease(hADX);
}

//+------------------------------------------------------------------+
//| Alert Dispatcher: MT5 Push + SMS Webhook (Twilio/Custom) + Mail  |
//+------------------------------------------------------------------+
void DispatchTradeAlert(const string title, const string message) {
   string fullMsg = StringFormat("[%s | %s %s] %s: %s",
                                 "${cfg.eaName}", _Symbol, EnumToString(_Period), title, message);
   Alert(fullMsg);

   if(InpEnablePushAlert)
      SendNotification(fullMsg);

   if(InpEnableEmailAlert)
      SendMail(title + " - " + _Symbol, fullMsg);

   if(InpEnableSMSWebhook && StringLen(InpSMSWebhookURL) > 10 && StringLen(InpSMSPhoneNumber) > 5) {
      // Ensure URL is added in MT5: Tools -> Options -> Expert Advisors -> Allow WebRequest
      char   postData[];
      char   result[];
      string resultHeaders;
      string body = StringFormat("To=%s&Body=%s", InpSMSPhoneNumber, fullMsg);
      StringToCharArray(body, postData, 0, WHOLE_ARRAY, CP_UTF8);

      string headers = "Content-Type: application/x-www-form-urlencoded\\r\\n";
      if(StringLen(InpSMSAuthHeader) > 0)
         headers += "Authorization: " + InpSMSAuthHeader + "\\r\\n";

      int status = WebRequest("POST", InpSMSWebhookURL, headers, 4000, postData, result, resultHeaders);
      if(status < 200 || status >= 300)
         PrintFormat("SMS WebRequest HTTP %d (verify URL whitelist in MT5 Options).", status);
   }
}

//+------------------------------------------------------------------+
//| Session Anchored VWAP + Standard Deviation Bands                 |
//+------------------------------------------------------------------+
VWAPData CalculateSessionVWAP() {
   VWAPData res = {0.0, 0.0, 0.0};
   MqlRates rates[];
   ArraySetAsSeries(rates, true);
   int copied = CopyRates(_Symbol, PERIOD_CURRENT, 0, 120, rates);
   if(copied < 10) return res;

   MqlDateTime curDt, barDt;
   TimeToStruct(rates[0].time, curDt);

   double cumPV = 0.0, cumV = 0.0, cumPV2 = 0.0;
   for(int i = 0; i < copied; i++) {
      TimeToStruct(rates[i].time, barDt);
      if(barDt.day_of_year != curDt.day_of_year && i > 12) break;
      double typical = (rates[i].high + rates[i].low + rates[i].close) / 3.0;
      double vol     = (double)MathMax((long)1, rates[i].tick_volume);
      cumPV  += typical * vol;
      cumV   += vol;
      cumPV2 += typical * typical * vol;
   }

   if(cumV <= 0) return res;
   res.vwap = cumPV / cumV;
   double variance = MathMax(0.0, (cumPV2 / cumV) - (res.vwap * res.vwap));
   double stdDev   = MathSqrt(variance);
   res.upperBand   = res.vwap + stdDev * InpVWAPMaxStdDev;
   res.lowerBand   = res.vwap - stdDev * InpVWAPMaxStdDev;
   return res;
}

//+------------------------------------------------------------------+
//| Rolling Tick Volume Profile (POC, VAH, VAL)                      |
//+------------------------------------------------------------------+
VolumeProfileData CalculateVolumeProfile() {
   VolumeProfileData vp = {0.0, 0.0, 0.0};
   MqlRates rates[];
   ArraySetAsSeries(rates, true);
   int lookback = MathMax(24, InpVPLookbackBars);
   int copied   = CopyRates(_Symbol, PERIOD_CURRENT, 1, lookback, rates);
   if(copied < 20) return vp;

   double minP = DBL_MAX, maxP = -DBL_MAX;
   for(int i = 0; i < copied; i++) {
      if(rates[i].low < minP)  minP = rates[i].low;
      if(rates[i].high > maxP) maxP = rates[i].high;
   }
   int bins = MathMax(10, MathMin(48, InpVPBins));
   double step = (maxP - minP) / bins;
   if(step <= 0) return vp;

   double volBins[];
   ArrayResize(volBins, bins);
   ArrayInitialize(volBins, 0.0);

   double totalVol = 0.0;
   for(int i = 0; i < copied; i++) {
      double typical = (rates[i].high + rates[i].low + rates[i].close) / 3.0;
      int idx = (int)MathFloor((typical - minP) / step);
      idx = MathMax(0, MathMin(bins - 1, idx));
      volBins[idx] += (double)rates[i].tick_volume;
      totalVol     += (double)rates[i].tick_volume;
   }

   int pocIdx = 0;
   for(int b = 1; b < bins; b++) {
      if(volBins[b] > volBins[pocIdx]) pocIdx = b;
   }

   double accVol = volBins[pocIdx];
   int upIdx = pocIdx, dnIdx = pocIdx;
   while(accVol < totalVol * 0.70 && (upIdx < bins - 1 || dnIdx > 0)) {
      double upV = (upIdx < bins - 1) ? volBins[upIdx + 1] : -1.0;
      double dnV = (dnIdx > 0)        ? volBins[dnIdx - 1] : -1.0;
      if(upV >= dnV && upIdx < bins - 1) { upIdx++; accVol += volBins[upIdx]; }
      else if(dnIdx > 0)                 { dnIdx--; accVol += volBins[dnIdx]; }
      else break;
   }

   vp.poc = minP + (pocIdx + 0.5) * step;
   vp.vah = minP + (upIdx + 1.0) * step;
   vp.val = minP + (dnIdx) * step;
   return vp;
}

//+------------------------------------------------------------------+
//| SMC: Market Structure Break (BOS) + Order Block + FVG + Fakeout  |
//+------------------------------------------------------------------+
int DetectMarketStructureBias(const MqlRates &r[], int count) {
   int lb = MathMax(3, InpBOSLookback / 2);
   double lastSwingHigh = 0.0, lastSwingLow = 0.0;

   for(int i = lb + 1; i < MathMin(count - lb, 60); i++) {
      bool isHigh = true, isLow = true;
      for(int k = 1; k <= lb; k++) {
         if(r[i].high <= r[i - k].high || r[i].high < r[i + k].high) isHigh = false;
         if(r[i].low  >= r[i - k].low  || r[i].low  > r[i + k].low)  isLow  = false;
      }
      if(isHigh && lastSwingHigh == 0.0) lastSwingHigh = r[i].high;
      if(isLow  && lastSwingLow  == 0.0) lastSwingLow  = r[i].low;
      if(lastSwingHigh > 0.0 && lastSwingLow > 0.0) break;
   }

   if(lastSwingHigh > 0.0 && r[1].close > lastSwingHigh) return  1; // Bullish BOS
   if(lastSwingLow  > 0.0 && r[1].close < lastSwingLow)  return -1; // Bearish BOS
   return 0;
}

bool HasAlignedOrderBlock(const MqlRates &r[], int dir, double atr) {
   for(int i = 2; i < 24; i++) {
      bool isBullOB = (dir ==  1 && r[i].close < r[i].open && r[i - 1].close > r[i].high);
      bool isBearOB = (dir == -1 && r[i].close > r[i].open && r[i - 1].close < r[i].low);
      if(isBullOB || isBearOB) {
         double midOB = (r[i].high + r[i].low) * 0.5;
         if(MathAbs(r[1].close - midOB) <= atr * InpOBMaxDistanceATR * 2.5)
            return true;
      }
   }
   return false;
}

bool HasAlignedFVG(const MqlRates &r[], int dir) {
   double minGap = InpFVGMinPoints * SymbolInfoDouble(_Symbol, SYMBOL_POINT);
   for(int i = 1; i < 18; i++) {
      if(dir ==  1 && r[i].low  > r[i + 2].high && (r[i].low  - r[i + 2].high) >= minGap) return true;
      if(dir == -1 && r[i].high < r[i + 2].low  && (r[i + 2].low - r[i].high) >= minGap) return true;
   }
   return false;
}

bool IsFakeBreakoutTrap(const MqlRates &r[], int dir) {
   int lb = MathMin(InpSRLookback, 50);
   double resHigh = -DBL_MAX, supLow = DBL_MAX;
   for(int i = 3; i < lb; i++) {
      if(r[i].high > resHigh) resHigh = r[i].high;
      if(r[i].low  < supLow)  supLow  = r[i].low;
   }
   // Bull trap: wick pierced resistance then closed back below
   bool bullTrap = (r[1].high > resHigh && r[1].close < resHigh && r[1].open < resHigh);
   // Bear trap: wick pierced support then closed back above
   bool bearTrap = (r[1].low  < supLow  && r[1].close > supLow  && r[1].open > supLow);

   if(InpFakeoutPolicy == FAKEOUT_FILTER_TRAP) {
      if(dir ==  1 && bullTrap) return true;
      if(dir == -1 && bearTrap) return true;
   }
   return false;
}

//+------------------------------------------------------------------+
//| Position Sizing from Risk % or Fixed Lot                         |
//+------------------------------------------------------------------+
double CalculateLotSize(double slDistancePrice) {
   double minLot  = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   double maxLot  = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MAX);
   double lotStep = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);

   if(InpLotMode == LOT_FIXED)
      return MathMax(minLot, MathMin(maxLot, NormalizeDouble(InpFixedLot, 2)));

   double tickSize  = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   double tickValue = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);
   if(tickSize <= 0 || tickValue <= 0 || slDistancePrice <= 0) return minLot;

   double riskMoney = AccountInfoDouble(ACCOUNT_BALANCE) * (InpRiskPercent / 100.0);
   double lossPerLot = (slDistancePrice / tickSize) * tickValue;
   if(lossPerLot <= 0) return minLot;

   double rawLot = riskMoney / lossPerLot;
   double stepped = MathFloor(rawLot / lotStep) * lotStep;
   return MathMax(minLot, MathMin(maxLot, NormalizeDouble(stepped, 2)));
}

//+------------------------------------------------------------------+
//| Manage Active Positions: Partial TP, Break-Even, Trail, 21MA Exit|
//+------------------------------------------------------------------+
void ManageOpenPositions(double fastMA1, double atr1, const MqlRates &bar1, bool isNewBar) {
   double pip    = PipSize();
   int    digits = (int)SymbolInfoInteger(_Symbol, SYMBOL_DIGITS);
   double bid    = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   double ask    = SymbolInfoDouble(_Symbol, SYMBOL_ASK);

   for(int i = PositionsTotal() - 1; i >= 0; i--) {
      if(!posInfo.SelectByIndex(i)) continue;
      if(posInfo.Symbol() != _Symbol || posInfo.Magic() != InpMagicNumber) continue;

      ulong  ticket = posInfo.Ticket();
      long   pType  = posInfo.PositionType();
      double openP  = posInfo.PriceOpen();
      double sl     = posInfo.StopLoss();
      double tp     = posInfo.TakeProfit();
      double vol    = posInfo.Volume();
      double curP   = (pType == POSITION_TYPE_BUY) ? bid : ask;

      // 1. 21 MA Cross Candle Close Exit (Profit or Loss) -> Close & Rearm/Flip
      if(InpExitOnFastMACross && isNewBar) {
         bool exitLong  = (pType == POSITION_TYPE_BUY  && bar1.close < fastMA1);
         bool exitShort = (pType == POSITION_TYPE_SELL && bar1.close > fastMA1);
         if(exitLong || exitShort) {
            double pnl = posInfo.Profit();
            if(trade.PositionClose(ticket)) {
               if(InpInstantFlipOn21MACross)
                  cooldownTime = 0; // Allow immediate opposite setup check on this closed candle
               else
                  cooldownTime = iTime(_Symbol, PERIOD_CURRENT, 0) + PeriodSeconds(_Period) * InpRearmCooldownBars;

               if(InpAlertOnMACrossExit) {
                  DispatchTradeAlert("21 MA Cross Exit",
                     StringFormat("Closed #%I64u (%s) @ %.5f | PnL: %.2f | Ready for next step.",
                                  ticket, (pnl >= 0 ? "PROFIT" : "LOSS"), curP, pnl));
               }
            }
            continue;
         }
      }

      // 2. Partial Take Profit + Auto Break-Even
      if(InpEnablePartialTP && partialDoneTicket != ticket && sl > 0) {
         double initRisk = MathAbs(openP - sl);
         double profitDist = (pType == POSITION_TYPE_BUY) ? (curP - openP) : (openP - curP);
         if(initRisk > 0 && profitDist >= initRisk * InpPartialTPTriggerR) {
            double lotStep = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);
            double minLot  = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
            double closeVol = MathFloor((vol * (InpPartialTPClosePct / 100.0)) / lotStep) * lotStep;
            if(closeVol >= minLot && (vol - closeVol) >= minLot) {
               if(trade.PositionClosePartial(ticket, closeVol)) {
                  partialDoneTicket = ticket;
                  if(InpAlertOnPartial) {
                     DispatchTradeAlert("Partial TP Executed",
                        StringFormat("Closed %.2f lots on #%I64u @ %.5f (%.1fR)", closeVol, ticket, curP, InpPartialTPTriggerR));
                  }
               }
            }
            if(InpMoveSLToBreakEven) {
               double beSL = (pType == POSITION_TYPE_BUY)
                  ? NormalizeDouble(openP + InpBreakEvenLockPips * pip, digits)
                  : NormalizeDouble(openP - InpBreakEvenLockPips * pip, digits);
               bool improve = (pType == POSITION_TYPE_BUY) ? (beSL > sl) : (sl == 0 || beSL < sl);
               if(improve) {
                  trade.PositionModify(ticket, beSL, tp);
                  sl = beSL;
               }
            }
         }
      }

      // 3. Dynamic Trailing Stop Loss AND Trailing Take Profit (Both SL & TP Advance With Trend)
      double updatedSL = sl;
      double updatedTP = tp;
      bool   modifyReq = false;

      if(InpEnableTrailingStop) {
         double gainPips = ((pType == POSITION_TYPE_BUY) ? (curP - openP) : (openP - curP)) / pip;
         if(gainPips >= InpTrailingStartPips) {
            double newSL = sl;
            if(InpTrailingMode == TRAIL_FIXED_PIPS) {
               newSL = (pType == POSITION_TYPE_BUY)
                  ? curP - InpTrailingDistancePips * pip
                  : curP + InpTrailingDistancePips * pip;
            } else if(InpTrailingMode == TRAIL_ATR) {
               newSL = (pType == POSITION_TYPE_BUY) ? (curP - atr1 * 1.15) : (curP + atr1 * 1.15);
            } else {
               newSL = (pType == POSITION_TYPE_BUY) ? (fastMA1 - atr1 * 0.25) : (fastMA1 + atr1 * 0.25);
            }
            newSL = NormalizeDouble(newSL, digits);
            double stepDist = InpTrailingStepPips * pip;
            if(pType == POSITION_TYPE_BUY && newSL > updatedSL + stepDist && newSL < bid) {
               updatedSL = newSL;
               modifyReq = true;
            }
            if(pType == POSITION_TYPE_SELL && (updatedSL == 0 || newSL < updatedSL - stepDist) && newSL > ask) {
               updatedSL = newSL;
               modifyReq = true;
            }
         }
      }

      if(InpEnableTrailingTP && updatedTP > 0) {
         double tpSpan = MathAbs(updatedTP - openP);
         double progressDist = (pType == POSITION_TYPE_BUY) ? (curP - openP) : (openP - curP);
         if(tpSpan > 0 && (progressDist / tpSpan) * 100.0 >= InpTrailingTPTriggerPct) {
            double tpStep = MathMax(InpTrailingTPStepPips * pip, atr1 * 0.9);
            if(pType == POSITION_TYPE_BUY && curP > fastMA1) {
               updatedTP = NormalizeDouble(updatedTP + tpStep, digits);
               double lockSL = NormalizeDouble(curP - MathMax(InpTrailingDistancePips * pip, atr1 * 1.1), digits);
               if(lockSL > updatedSL && lockSL < bid) updatedSL = lockSL;
               modifyReq = true;
            } else if(pType == POSITION_TYPE_SELL && curP < fastMA1) {
               updatedTP = NormalizeDouble(updatedTP - tpStep, digits);
               double lockSL = NormalizeDouble(curP + MathMax(InpTrailingDistancePips * pip, atr1 * 1.1), digits);
               if((updatedSL == 0 || lockSL < updatedSL) && lockSL > ask) updatedSL = lockSL;
               modifyReq = true;
            }
         }
      }

      if(modifyReq) {
         trade.PositionModify(ticket, updatedSL, updatedTP);
      }
   }
}

//+------------------------------------------------------------------+
//| Main Tick Handler                                                |
//+------------------------------------------------------------------+
void OnTick() {
   // Daily Reset & Drawdown Guard
   MqlDateTime dt;
   TimeCurrent(dt);
   if(dt.day_of_year != lastTradeDay) {
      lastTradeDay = dt.day_of_year;
      dayStartBal  = AccountInfoDouble(ACCOUNT_BALANCE);
      dayTradeCnt  = 0;
   }

   MqlRates rates[];
   ArraySetAsSeries(rates, true);
   int copied = CopyRates(_Symbol, PERIOD_CURRENT, 0, 80, rates);
   if(copied < 60) return;

   double fastMA[], slowMA[], atrBuf[], adxBuf[];
   ArraySetAsSeries(fastMA, true);
   ArraySetAsSeries(slowMA, true);
   ArraySetAsSeries(atrBuf, true);
   ArraySetAsSeries(adxBuf, true);

   if(CopyBuffer(hFastMA, 0, 0, 5, fastMA) < 5) return;
   if(CopyBuffer(hSlowMA, 0, 0, 5, slowMA) < 5) return;
   if(CopyBuffer(hATR,    0, 0, 55, atrBuf) < 55) return;
   if(CopyBuffer(hADX,    0, 0, 5, adxBuf) < 5) return;

   bool isNewBar = (rates[0].time != lastBarTime);
   if(isNewBar) lastBarTime = rates[0].time;

   // Always manage open trades (Partial TP, Trailing SL, 21 MA Cross Exit)
   ManageOpenPositions(fastMA[1], atrBuf[1], rates[1], isNewBar);

   if(!isNewBar) return;
   if(rates[0].time < cooldownTime) return;

   // Check existing position on this symbol/magic
   for(int i = PositionsTotal() - 1; i >= 0; i--) {
      if(posInfo.SelectByIndex(i) && posInfo.Symbol() == _Symbol && posInfo.Magic() == InpMagicNumber)
         return;
   }

   // Daily Loss & Trade Count Guard
   double equity = AccountInfoDouble(ACCOUNT_EQUITY);
   if(dayStartBal > 0 && ((dayStartBal - equity) / dayStartBal) * 100.0 >= InpMaxDailyLossPct) return;
   if(dayTradeCnt >= InpMaxTradesPerDay) return;

   // Spread & Session Filter
   long spread = SymbolInfoInteger(_Symbol, SYMBOL_SPREAD);
   if(spread > InpMaxSpreadPoints) return;
   if(InpUseSessionFilter && (dt.hour < InpSessionStartHour || dt.hour >= InpSessionEndHour)) return;

   // 1. Entry Trigger: Direct 21 MA Candle Close Cross OR 21/50 MA Trend Alignment
   bool bullCross = (fastMA[2] <= slowMA[2] && fastMA[1] > slowMA[1]);
   bool bearCross = (fastMA[2] >= slowMA[2] && fastMA[1] < slowMA[1]);
   bool directBull21 = (rates[2].close <= fastMA[2] && rates[1].close > fastMA[1]);
   bool directBear21 = (rates[2].close >= fastMA[2] && rates[1].close < fastMA[1]);

   bool bullTrig = (InpEntryTriggerMode == ENTRY_MA21_DIRECT_CROSS)
      ? directBull21
      : (bullCross || (fastMA[1] > slowMA[1] && directBull21 && rates[1].close > slowMA[1]));
   bool bearTrig = (InpEntryTriggerMode == ENTRY_MA21_DIRECT_CROSS)
      ? directBear21
      : (bearCross || (fastMA[1] < slowMA[1] && directBear21 && rates[1].close < slowMA[1]));

   int dir = 0;
   if(bullTrig) dir =  1;
   if(bearTrig) dir = -1;
   if(dir == 0) return;

   // 2. Signal Candle Open/Close Confirmation
   if(InpCandleCloseConfirm) {
      if(dir ==  1 && !(rates[1].close > rates[1].open && rates[1].close > fastMA[1])) return;
      if(dir == -1 && !(rates[1].close < rates[1].open && rates[1].close < fastMA[1])) return;
   }

   // 3. Custom Noise Filters (ADX, ATR Regime, Body Efficiency)
   if(InpEnableADXFilter && adxBuf[1] < InpADXMinThreshold) return;

   if(InpEnableATRFilter) {
      double avgATR = 0.0;
      for(int k = 1; k <= 50; k++) avgATR += atrBuf[k];
      avgATR /= 50.0;
      double ratio = (avgATR > 0) ? (atrBuf[1] / avgATR) : 1.0;
      if(ratio < InpATRMinRatio || ratio > InpATRMaxRatio) return;
   }

   if(InpEnableBodyEfficiency) {
      double range = MathMax(rates[1].high - rates[1].low, SymbolInfoDouble(_Symbol, SYMBOL_POINT));
      double eff   = (MathAbs(rates[1].close - rates[1].open) / range) * 100.0;
      if(eff < InpMinBodyEfficiencyPct) return;
   }

   // 4. Smart Money Concepts Filter
   if(InpEnableSMC) {
      if(InpRequireBOS) {
         int bosBias = DetectMarketStructureBias(rates, copied);
         if(bosBias != 0 && bosBias != dir) return;
      }
      if(InpEnableFakeoutFilter && IsFakeBreakoutTrap(rates, dir)) return;
      bool hasOB  = (!InpEnableOrderBlock) || HasAlignedOrderBlock(rates, dir, atrBuf[1]);
      bool hasFVG = (!InpEnableFVG)        || HasAlignedFVG(rates, dir);
      if(InpEnableOrderBlock && InpEnableFVG && !hasOB && !hasFVG) return;
   }

   // 5. VWAP & Volume Profile Filter
   VWAPData vwapData = CalculateSessionVWAP();
   if(InpEnableVWAP && vwapData.vwap > 0) {
      if(dir ==  1 && rates[1].close > vwapData.upperBand) return;
      if(dir == -1 && rates[1].close < vwapData.lowerBand) return;
   }

   VolumeProfileData vp = CalculateVolumeProfile();
   if(InpEnableVolumeProfile && InpVPAvoidLowVolume && vp.poc > 0) {
      if(rates[1].close < vp.val - atrBuf[1] || rates[1].close > vp.vah + atrBuf[1]) return;
   }

   // 6. Compute SL, TP, Lot Size & Execute Trade
   double pip    = PipSize();
   int    digits = (int)SymbolInfoInteger(_Symbol, SYMBOL_DIGITS);
   double entryP = (dir == 1) ? SymbolInfoDouble(_Symbol, SYMBOL_ASK) : SymbolInfoDouble(_Symbol, SYMBOL_BID);

   double slDist = InpSLFixedPips * pip;
   if(InpSLMode == SL_ATR_DYNAMIC) {
      slDist = MathMax(atrBuf[1] * InpSLATRMultiplier, pip * 8.0);
   } else if(InpSLMode == SL_STRUCTURE_OB) {
      double swSL = (dir == 1) ? rates[1].low : rates[1].high;
      for(int k = 2; k <= 6; k++) {
         if(dir ==  1 && rates[k].low  < swSL) swSL = rates[k].low;
         if(dir == -1 && rates[k].high > swSL) swSL = rates[k].high;
      }
      slDist = MathMax(MathAbs(entryP - swSL) + atrBuf[1] * 0.3, atrBuf[1] * 0.9);
   }

   double tpDist = slDist * InpTPRiskReward;
   if(InpTPMode == TP_FIXED_PIPS) {
      tpDist = InpTPFixedPips * pip;
   } else if(InpTPMode == TP_POC_SR_TARGET && vp.poc > 0) {
      double target = (dir == 1) ? vp.vah : vp.val;
      tpDist = MathMax(MathAbs(target - entryP), slDist * 1.8);
   }

   double slPrice = NormalizeDouble((dir == 1) ? (entryP - slDist) : (entryP + slDist), digits);
   double tpPrice = NormalizeDouble((dir == 1) ? (entryP + tpDist) : (entryP - tpDist), digits);
   double lots    = CalculateLotSize(slDist);

   bool ok = false;
   if(dir == 1) ok = trade.Buy(lots, _Symbol, entryP, slPrice, tpPrice, "${cfg.eaName} BUY");
   else         ok = trade.Sell(lots, _Symbol, entryP, slPrice, tpPrice, "${cfg.eaName} SELL");

   if(ok) {
      dayTradeCnt++;
      partialDoneTicket = 0;
      if(InpAlertOnOpen) {
         DispatchTradeAlert(dir == 1 ? "BUY Trade Opened" : "SELL Trade Opened",
            StringFormat("Lots: %.2f | Entry: %.5f | SL: %.5f | TP: %.5f | VWAP: %.5f | POC: %.5f",
                         lots, entryP, slPrice, tpPrice, vwapData.vwap, vp.poc));
      }
   }
}
//+------------------------------------------------------------------+
`;
}

export function generateMT5SetFile(cfg: EAConfig): string {
  return `; MT5 Strategy Tester Preset for ${cfg.eaName}
InpMagicNumber=${cfg.magicNumber}
InpFastMAPeriod=${cfg.fastMAPeriod}
InpSlowMAPeriod=${cfg.slowMAPeriod}
InpEntryTriggerMode=${cfg.entryTriggerMode === 'MA21_DIRECT_CROSS' ? 1 : 0}
InpCandleCloseConfirm=${cfg.requireCandleCloseConfirm}
InpExitOnFastMACross=${cfg.exitOnFastMACross}
InpInstantFlipOn21MACross=${cfg.instantFlipOn21MACross}
InpRearmCooldownBars=${cfg.rearmCooldownBars}
InpEnableSMC=${cfg.enableSMC}
InpRequireBOS=${cfg.requireBOS}
InpBOSLookback=${cfg.bosLookback}
InpEnableOrderBlock=${cfg.enableOrderBlock}
InpOBMaxDistanceATR=${cfg.obMaxDistanceATR}
InpEnableFVG=${cfg.enableFVG}
InpFVGMinPoints=${cfg.fvgMinPoints}
InpEnableSRZones=${cfg.enableSRZones}
InpSRLookback=${cfg.srLookback}
InpEnableFakeoutFilter=${cfg.enableFakeoutFilter}
InpEnableVWAP=${cfg.enableVWAP}
InpVWAPMaxStdDev=${cfg.vwapMaxStdDev}
InpEnableVolumeProfile=${cfg.enableVolumeProfile}
InpVPLookbackBars=${cfg.vpLookbackBars}
InpVPBins=${cfg.vpBins}
InpVPAvoidLowVolume=${cfg.vpAvoidLowVolume}
InpEnableADXFilter=${cfg.enableADXFilter}
InpADXPeriod=${cfg.adxPeriod}
InpADXMinThreshold=${cfg.adxMinThreshold}
InpEnableATRFilter=${cfg.enableATRFilter}
InpATRPeriod=${cfg.atrPeriod}
InpATRMinRatio=${cfg.atrMinRatio}
InpATRMaxRatio=${cfg.atrMaxRatio}
InpEnableBodyEfficiency=${cfg.enableBodyEfficiency}
InpMinBodyEfficiencyPct=${cfg.minBodyEfficiencyPct}
InpMaxSpreadPoints=${cfg.maxSpreadPoints}
InpUseSessionFilter=${cfg.useSessionFilter}
InpSessionStartHour=${cfg.sessionStartHour}
InpSessionEndHour=${cfg.sessionEndHour}
InpRiskPercent=${cfg.riskPercent}
InpFixedLot=${cfg.fixedLotSize}
InpSLFixedPips=${cfg.slFixedPips}
InpSLATRMultiplier=${cfg.slATRMultiplier}
InpTPRiskReward=${cfg.tpRiskReward}
InpTPFixedPips=${cfg.tpFixedPips}
InpEnablePartialTP=${cfg.enablePartialTP}
InpPartialTPTriggerR=${cfg.partialTPTriggerR}
InpPartialTPClosePct=${cfg.partialTPClosePct}
InpMoveSLToBreakEven=${cfg.moveSLToBreakEven}
InpBreakEvenLockPips=${cfg.breakEvenLockPips}
InpEnableTrailingStop=${cfg.enableTrailingStop}
InpTrailingStartPips=${cfg.trailingStartPips}
InpTrailingDistancePips=${cfg.trailingDistancePips}
InpTrailingStepPips=${cfg.trailingStepPips}
InpEnableTrailingTP=${cfg.enableTrailingTP}
InpTrailingTPTriggerPct=${cfg.trailingTPTriggerPct}
InpTrailingTPStepPips=${cfg.trailingTPStepPips}
InpMaxDailyLossPct=${cfg.maxDailyLossPct}
InpMaxTradesPerDay=${cfg.maxTradesPerDay}
InpEnablePushAlert=${cfg.enablePushNotification}
InpEnableSMSWebhook=${cfg.enableSMSWebhook}
InpSMSPhoneNumber=${cfg.smsRecipientPhone}
`;
}
