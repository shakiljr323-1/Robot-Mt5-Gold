import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2, SlidersHorizontal } from 'lucide-react';
import { EAConfig, SimulatedTrade, SymbolProfile } from '../types/ea';
import { generateMQL5Source, generateMT5SetFile } from '../engine/mql5Generator';

interface Mql5CodeStudioProps {
  config: EAConfig;
  profile: SymbolProfile;
  sampleTrade?: SimulatedTrade;
  onDownloadMQ5: () => void;
}

export const Mql5CodeStudio: React.FC<Mql5CodeStudioProps> = ({
  config,
  profile,
  sampleTrade,
  onDownloadMQ5,
}) => {
  const [copied, setCopied] = useState(false);
  const [activeFile, setActiveFile] = useState<'mq5' | 'set'>('mq5');

  const mq5Code = useMemo(() => generateMQL5Source(config), [config]);
  const setFile = useMemo(() => generateMT5SetFile(config), [config]);
  const displayedCode = activeFile === 'mq5' ? mq5Code : setFile;
  const lines = useMemo(() => displayedCode.split('\n'), [displayedCode]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(displayedCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadSet = () => {
    const blob = new Blob([setFile], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${config.eaName}.set`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const smsSample =
    sampleTrade?.smsPreview ??
    `[${config.eaName}] BUY ${profile.symbol} (${profile.timeframe}) @ ${profile.basePrice.toFixed(profile.decimals)} | SL & TP set | VWAP + SMC Confirmed`;

  return (
    <div className="space-y-6">
      {/* Top Action Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">
            MQL5 Expert Advisor Source
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Compiles directly in MetaEditor 5. Attaches to any chart symbol and timeframe via _Symbol and PERIOD_CURRENT.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-200 bg-[#111827] hover:bg-slate-800 border border-slate-700 rounded-lg transition-colors whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied to Clipboard' : 'Copy Code'}
          </button>
          <button
            type="button"
            onClick={handleDownloadSet}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-200 bg-[#111827] hover:bg-slate-800 border border-slate-700 rounded-lg transition-colors whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Download .set Preset
          </button>
          <button
            type="button"
            onClick={onDownloadMQ5}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-950 bg-emerald-500 hover:bg-emerald-400 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Download {config.eaName}.mq5
          </button>
        </div>
      </div>

      {/* Main Split: Source Code Viewer + Installation & SMS Setup Guide */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Code Viewer */}
        <div className="xl:col-span-8 bg-[#0D131F] border border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-2.5 bg-[#111827] border-b border-slate-800 flex items-center justify-between gap-4">
            <div className="flex items-center gap-1 p-1 bg-[#0B0F17] rounded-lg border border-slate-800">
              <button
                type="button"
                onClick={() => setActiveFile('mq5')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeFile === 'mq5'
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <FileCode2 className="w-3.5 h-3.5" />
                {config.eaName}.mq5
              </button>
              <button
                type="button"
                onClick={() => setActiveFile('set')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeFile === 'set'
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                {config.eaName}.set
              </button>
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-400">
              {lines.length} lines · MQL5 Strict
            </div>
          </div>

          <div className="max-h-[620px] overflow-auto p-4 font-mono text-xs leading-6">
            <table className="w-full border-collapse">
              <tbody>
                {lines.map((line, idx) => (
                  <tr key={idx} className="hover:bg-slate-800/35">
                    <td className="select-none pr-4 text-right text-slate-600 tabular-nums align-top w-10">
                      {idx + 1}
                    </td>
                    <td className="whitespace-pre text-slate-200">
                      {line.trimStart().startsWith('//') ? (
                        <span className="text-slate-500">{line}</span>
                      ) : line.trimStart().startsWith('input ') ||
                        line.trimStart().startsWith('#') ? (
                        <span className="text-sky-300">{line}</span>
                      ) : (
                        line
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Side: MT5 Compilation & SMS Setup Instructions */}
        <div className="xl:col-span-4 space-y-5">
          <div className="bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="text-base font-semibold text-slate-100">
              MetaTrader 5 Installation Guide
            </h3>
            <ol className="space-y-3 text-sm text-slate-300 leading-relaxed">
              <li className="flex gap-3">
                <span className="font-mono text-xs text-emerald-400 mt-0.5 shrink-0">01.</span>
                <span>
                  Open MT5, press <strong className="text-slate-100 font-medium">File → Open Data Folder</strong>, then place the downloaded <code className="font-mono text-xs text-sky-300">.mq5</code> file inside <code className="font-mono text-xs text-slate-200">MQL5/Experts/</code>.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="font-mono text-xs text-emerald-400 mt-0.5 shrink-0">02.</span>
                <span>
                  Press <strong className="text-slate-100 font-medium">F4</strong> to open MetaEditor 5, open the file, and click <strong className="text-slate-100 font-medium">Compile (F7)</strong> to generate the <code className="font-mono text-xs text-sky-300">.ex5</code> executable.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="font-mono text-xs text-emerald-400 mt-0.5 shrink-0">03.</span>
                <span>
                  Enable <strong className="text-slate-100 font-medium">Algo Trading</strong> in MT5, drag the EA onto any chart and any timeframe (M1 to D1), and optionally load the <code className="font-mono text-xs text-sky-300">.set</code> preset file in the Inputs tab.
                </span>
              </li>
            </ol>
          </div>

          <div className="bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="text-base font-semibold text-slate-100">
              SMS & Mobile Push Activation
            </h3>
            <div className="space-y-3 text-sm text-slate-300 leading-relaxed">
              <p>
                <strong className="text-slate-100 font-medium">Instant Free Push Alerts:</strong> In MT5 desktop, go to <code className="font-mono text-xs text-slate-200">Tools → Options → Notifications</code>, enable Push Notifications, and enter your MetaQuotes ID from the MT5 mobile app.
              </p>
              <p>
                <strong className="text-slate-100 font-medium">Direct Phone SMS (WebRequest):</strong> Go to <code className="font-mono text-xs text-slate-200">Tools → Options → Expert Advisors</code>, check <em>Allow WebRequest for listed URL</em>, and add your SMS gateway domain (e.g. <code className="font-mono text-xs text-sky-300">https://api.twilio.com</code>).
              </p>
            </div>

            <div className="pt-3 border-t border-slate-800">
              <div className="text-xs text-slate-400 mb-2">
                Live Alert Payload Preview · To {config.smsRecipientPhone}
              </div>
              <div className="bg-[#0B0F17] border border-slate-800 rounded-lg p-3 font-mono text-xs text-emerald-300 leading-relaxed break-words">
                {smsSample}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
