import { buildClassicOrderFormModel } from "@/lib/classic-order-form";
import type { PublicQuoteDetail } from "@/lib/quotes";

export function ClassicOrderFormSheet({ quote }: { quote: PublicQuoteDetail }) {
  const model = buildClassicOrderFormModel(quote);

  return (
    <article className="mx-auto max-w-4xl rounded-2xl border border-slate-200 bg-white p-6 text-black shadow-sm sm:p-10 print:rounded-none print:border-0 print:p-0 print:shadow-none">
      {/* Top-right quote number */}
      <div className="mb-1 text-right font-mono text-xs text-slate-600 print:text-[11px] print:text-black">
        單號：{model.quoteNumber}
      </div>

      {/* Classic Centered Header */}
      <header className="mb-4 text-center text-black">
        <h1 className="text-2xl font-bold tracking-wider sm:text-3xl">{model.title}</h1>
        <p className="mt-1.5 overflow-x-auto text-xs whitespace-pre text-black">
          {model.contactLine}
        </p>
      </header>

      {/* 6-row Black-Bordered Customer Table */}
      <div className="overflow-x-auto print:overflow-visible">
        <table className="w-full border-collapse border border-black text-xs text-black">
          <tbody>
            <tr>
              <th
                scope="row"
                className="w-24 border border-black px-2.5 py-1.5 text-center font-bold whitespace-nowrap"
              >
                訂貨單位
              </th>
              <td className="w-[38%] border border-black px-2.5 py-1.5">
                {model.customer.orderingUnit}
              </td>
              <th
                scope="row"
                className="w-20 border border-black px-2.5 py-1.5 text-center font-bold whitespace-nowrap"
              >
                日期
              </th>
              <td className="border border-black px-2.5 py-1.5 whitespace-nowrap">
                {model.dateText}
              </td>
            </tr>
            <tr>
              <th
                scope="row"
                className="border border-black px-2.5 py-1.5 text-center font-bold whitespace-nowrap"
              >
                抬頭
              </th>
              <td colSpan={3} className="border border-black px-2.5 py-1.5">
                {model.customer.invoiceTitle}
              </td>
            </tr>
            <tr>
              <th
                scope="row"
                className="border border-black px-2.5 py-1.5 text-center font-bold whitespace-nowrap"
              >
                手機號碼
              </th>
              <td className="border border-black px-2.5 py-1.5">{model.customer.mobilePhone}</td>
              <th
                scope="row"
                className="border border-black px-2.5 py-1.5 text-center font-bold whitespace-nowrap"
              >
                統編
              </th>
              <td className="border border-black px-2.5 py-1.5 font-mono">
                {model.customer.taxId}
              </td>
            </tr>
            <tr>
              <th
                scope="row"
                className="border border-black px-2.5 py-1.5 text-center font-bold whitespace-nowrap"
              >
                市內電話
              </th>
              <td className="border border-black px-2.5 py-1.5">{model.customer.landlinePhone}</td>
              <th
                scope="row"
                className="border border-black px-2.5 py-1.5 text-center font-bold whitespace-nowrap"
              >
                傳真
              </th>
              <td className="border border-black px-2.5 py-1.5">{model.customer.fax}</td>
            </tr>
            <tr>
              <th
                scope="row"
                className="border border-black px-2.5 py-1.5 text-center font-bold whitespace-nowrap"
              >
                收貨人
              </th>
              <td className="border border-black px-2.5 py-1.5">{model.customer.recipient}</td>
              <th
                scope="row"
                className="border border-black px-2.5 py-1.5 text-center font-bold whitespace-nowrap"
              >
                E-mail
              </th>
              <td className="border border-black px-2.5 py-1.5">{model.customer.email}</td>
            </tr>
            <tr>
              <th
                scope="row"
                className="border border-black px-2.5 py-1.5 text-center font-bold whitespace-nowrap"
              >
                住址
              </th>
              <td colSpan={3} className="border border-black px-2.5 py-1.5">
                {model.customer.address}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Section Title */}
      <h2 className="my-2 text-sm font-bold text-black">訂單內容</h2>

      {/* 8-column Black-Bordered Items & Summary Table (no tfoot to prevent page-break duplication) */}
      <div className="overflow-x-auto print:overflow-visible">
        <table className="w-full border-collapse border border-black text-xs text-black">
          <thead>
            <tr>
              <th className="w-12 border border-black px-2 py-1.5 text-center font-bold">項次</th>
              <th className="w-24 border border-black px-2 py-1.5 text-center font-bold">編號</th>
              <th className="border border-black px-2 py-1.5 text-center font-bold">品名</th>
              <th className="w-28 border border-black px-2 py-1.5 text-center font-bold">規格</th>
              <th className="w-16 border border-black px-2 py-1.5 text-center font-bold">數量</th>
              <th className="w-24 border border-black px-2 py-1.5 text-center font-bold">單價</th>
              <th className="w-28 border border-black px-2 py-1.5 text-center font-bold">金額</th>
              <th className="w-36 border border-black px-2 py-1.5 text-center font-bold">備註</th>
            </tr>
          </thead>
          <tbody>
            {model.rows.map((row) => (
              <tr key={row.index} data-testid="classic-order-item-row" className="h-8">
                <td className="border border-black px-1.5 py-1 text-center">{row.index}</td>
                <td className="border border-black px-1.5 py-1 font-mono whitespace-nowrap">
                  {row.skuCode}
                </td>
                <td className="border border-black px-2 py-1">{row.productName}</td>
                <td className="border border-black px-1.5 py-1 text-center">{row.specName}</td>
                <td className="border border-black px-1.5 py-1 text-right whitespace-nowrap">
                  {row.quantityText}
                </td>
                <td className="border border-black px-1.5 py-1 text-right whitespace-nowrap">
                  {row.unitPriceText}
                </td>
                <td className="border border-black px-1.5 py-1 text-right whitespace-nowrap">
                  {row.amountText}
                </td>
                <td className="border border-black px-1.5 py-1 text-xs print:text-[11px]">
                  {row.remarkText}
                </td>
              </tr>
            ))}
            <tr className="print-avoid-break">
              <td
                colSpan={2}
                className="border border-black px-2 py-2.5 text-center text-base font-bold tracking-[0.4em]"
              >
                合計
              </td>
              <td
                colSpan={4}
                className="border border-black px-2.5 py-2 text-left text-xs leading-relaxed print:text-[11px]"
              >
                {model.footer.summaryRemarkText}
              </td>
              <td className="border border-black px-2 py-2.5 text-right font-bold whitespace-nowrap">
                {model.footer.totalAmountText}
              </td>
              <td className="border border-black px-2 py-2 text-xs print:text-[11px]"></td>
            </tr>
          </tbody>
        </table>
      </div>
    </article>
  );
}
