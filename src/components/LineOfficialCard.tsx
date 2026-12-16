"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { COMPANY_INFO } from "@/lib/company";

export function LineOfficialCard({
  compact = false,
}: {
  compact?: boolean;
}) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(COMPANY_INFO.lineOfficialUrl, {
      width: compact ? 112 : 136,
      margin: 1,
      color: {
        dark: "#0f172a",
        light: "#ffffff",
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [compact]);

  return (
    <div
      className={`rounded-xl border border-emerald-200 bg-emerald-50/70 ${
        compact ? "p-3.5" : "p-4"
      } flex flex-col sm:flex-row items-center gap-4`}
    >
      <div className="shrink-0 bg-white p-1.5 rounded-lg border border-emerald-200 shadow-2xs">
        {qrDataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={qrDataUrl}
            alt={`駿英企業社 LINE 官方帳號 ${COMPANY_INFO.lineOfficialId} QR Code`}
            width={compact ? 104 : 120}
            height={compact ? 104 : 120}
            className="block rounded"
          />
        ) : (
          <div
            className={`${
              compact ? "w-[104px] h-[104px]" : "w-[120px] h-[120px]"
            } flex items-center justify-center text-[11px] text-slate-400 bg-slate-50 rounded`}
          >
            QR 載入中
          </div>
        )}
      </div>

      <div className="flex-1 text-center sm:text-left space-y-1.5">
        <div className="text-sm font-bold text-emerald-950">
          加入駿英企業社 LINE 官方帳號（{COMPANY_INFO.lineOfficialId}）
        </div>
        <p className="text-xs text-emerald-900/80 leading-relaxed">
          手機掃描 QR Code 或點擊下方按鈕加入好友，即可透過 LINE 與我們確認報價、客製規格與交期。
        </p>
        <div className="pt-1">
          <a
            href={COMPANY_INFO.lineOfficialUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
          >
            加入 LINE 官方帳號好友
          </a>
        </div>
      </div>
    </div>
  );
}
