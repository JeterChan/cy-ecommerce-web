"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { COMPANY_INFO } from "@/lib/company";

export function LineOfficialCard({ compact = false }: { compact?: boolean }) {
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
      } flex flex-col items-center gap-4 sm:flex-row`}
    >
      <div className="shrink-0 rounded-lg border border-emerald-200 bg-white p-1.5 shadow-2xs">
        {qrDataUrl ? (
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
              compact ? "h-[104px] w-[104px]" : "h-[120px] w-[120px]"
            } flex items-center justify-center rounded bg-slate-50 text-[11px] text-slate-400`}
          >
            QR 載入中
          </div>
        )}
      </div>

      <div className="flex-1 space-y-1.5 text-center sm:text-left">
        <div className="text-sm font-bold text-emerald-950">
          加入駿英企業社 LINE 官方帳號（{COMPANY_INFO.lineOfficialId}）
        </div>
        <p className="text-xs leading-relaxed text-emerald-900/80">
          手機掃描 QR Code 或點擊下方按鈕加入好友，即可透過 LINE 與我們確認報價、客製規格與交期。
        </p>
        <div className="pt-1">
          <a
            href={COMPANY_INFO.lineOfficialUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-700"
          >
            加入 LINE 官方帳號好友
          </a>
        </div>
      </div>
    </div>
  );
}
