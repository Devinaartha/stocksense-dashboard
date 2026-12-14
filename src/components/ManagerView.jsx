import React, { useState } from "react";

const formatIDR = (num) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(num) ? num : 0);

function estimateDepletion(item, historyList) {
  const logs = historyList
    .filter((h) => h.itemId === item.id)
    .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));

  let totalUsed = 0;
  let elapsedHours = 1;

  if (logs.length >= 2) {
    const first = logs[0];
    const last = logs[logs.length - 1];
    const diffMs = Math.max(
      60000,
      (last.timestamp || Date.now()) - (first.timestamp || Date.now() - 3600000)
    );
    elapsedHours = diffMs / (1000 * 60 * 60);

    for (let i = 1; i < logs.length; i++) {
      const delta = Number(logs[i - 1].value ?? 0) - Number(logs[i].value ?? 0);
      if (delta > 0) totalUsed += delta;
    }
  }

  const burnRatePerHour =
    totalUsed > 0
      ? totalUsed / elapsedHours
      : Math.max(0.01, (Number(item.capacity) || 1) * 0.08);

  const remaining = Math.max(0, Number(item.currentValue) || 0);
  const hoursLeft = remaining / burnRatePerHour;

  return {
    burnRatePerHour: burnRatePerHour.toFixed(1),
    hoursLeftText:
      remaining <= 0
        ? "Habis"
        : hoursLeft < 1
        ? `~${Math.max(1, Math.round(hoursLeft * 60))} mnt`
        : `~${hoursLeft.toFixed(1)} jam`,
  };
}

export default function ManagerView({
  items,
  historyList,
  prices,
  onPriceChange,
  onSimulateLog,
}) {
  const [filterItem, setFilterItem] = useState("all");

  let totalStockValue = 0;
  let totalRestockCost = 0;

  const rows = items.map((item) => {
    const pricePerUnit = Number(prices[item.id] ?? item.pricePerUnit ?? 0);
    const currentVal = Number(item.currentValue) || 0;
    const capacityVal = Math.max(currentVal, Number(item.capacity) || 0);
    const missingVal = Math.max(0, capacityVal - currentVal);

    const stockValue = currentVal * pricePerUnit;
    const restockCost = missingVal * pricePerUnit;

    totalStockValue += stockValue;
    totalRestockCost += restockCost;

    const est = estimateDepletion(item, historyList);
    return {
      ...item,
      pricePerUnit,
      stockValue,
      restockCost,
      ...est,
    };
  });

  const usedCost = historyList.reduce((sum, log) => {
    const unitPrice = Number(prices[log.itemId] ?? 0);
    const usedQty = Math.max(0, Number(log.usedDelta ?? 0));
    return sum + usedQty * unitPrice;
  }, 0);

  const visibleHistory =
    filterItem === "all"
      ? historyList
      : historyList.filter((h) => h.itemId === filterItem);

  return (
    <div className="space-y-6">
      {/* Ringkasan angka */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="border border-[#2e2a27] bg-[#191715] p-5">
          <div className="font-mono text-xs uppercase text-[#8f877d]">Nilai stok tersisa</div>
          <div className="mt-2 font-mono text-2xl font-bold text-white">
            {formatIDR(totalStockValue)}
          </div>
          <div className="mt-1 text-xs text-[#8f877d]">Berdasarkan sisa gram / ml aktif</div>
        </div>

        <div className="border border-[#2e2a27] bg-[#191715] p-5">
          <div className="font-mono text-xs uppercase text-[#8f877d]">Biaya terpakai (log)</div>
          <div className="mt-2 font-mono text-2xl font-bold text-amber-400">
            {formatIDR(usedCost)}
          </div>
          <div className="mt-1 text-xs text-[#8f877d]">Dari selisih pemakaian tercatat</div>
        </div>

        <div className="border border-[#2e2a27] bg-[#191715] p-5">
          <div className="font-mono text-xs uppercase text-[#8f877d]">Estimasi restock penuh</div>
          <div className="mt-2 font-mono text-2xl font-bold text-[#edeae4]">
            {formatIDR(totalRestockCost)}
          </div>
          <div className="mt-1 text-xs text-[#8f877d]">Untuk mengisi kembali ke 100%</div>
        </div>
      </div>

      {/* Tabel stok, prediksi habis & harga */}
      <div className="border border-[#2e2a27] bg-[#191715] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">Stok, Estimasi Habis &amp; Harga</h2>
            <p className="text-xs text-[#8f877d]">
              Harga satuan (per g atau per ml) bisa disesuaikan langsung di tabel
            </p>
          </div>
          <button
            onClick={onSimulateLog}
            className="border border-[#38332e] bg-[#221f1c] px-3 py-1.5 font-mono text-xs text-[#edeae4] hover:bg-[#2d2925]"
          >
            + Simpan snapshot ke /history
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#2b2825] font-mono text-[11px] uppercase text-[#8f877d]">
                <th className="py-2.5 pr-4">Bahan</th>
                <th className="py-2.5 px-4">Sisa</th>
                <th className="py-2.5 px-4">Laju / Jam</th>
                <th className="py-2.5 px-4">Habis Dalam</th>
                <th className="py-2.5 px-4">Harga / Unit</th>
                <th className="py-2.5 px-4">Nilai Sisa</th>
                <th className="py-2.5 pl-4">Biaya Restock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#23201d]">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-[#1f1c19]">
                  <td className="py-3 pr-4 font-medium text-white">{r.name}</td>
                  <td className="py-3 px-4 font-mono text-xs text-[#d6cfc5]">
                    {r.currentValue} {r.unit} ({Math.round(r.percentage ?? 0)}%)
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-[#a8a096]">
                    {r.burnRatePerHour} {r.unit}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs font-semibold text-amber-400">
                    {r.hoursLeftText}
                  </td>
                  <td className="py-3 px-4">
                    <input
                      type="number"
                      min="0"
                      step="50"
                      value={r.pricePerUnit}
                      onChange={(e) => onPriceChange(r.id, Number(e.target.value))}
                      className="w-24 border border-[#38332e] bg-[#141312] px-2 py-1 font-mono text-xs text-white focus:border-amber-500 focus:outline-none"
                    />
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-emerald-300">
                    {formatIDR(r.stockValue)}
                  </td>
                  <td className="py-3 pl-4 font-mono text-xs text-[#d6cfc5]">
                    {formatIDR(r.restockCost)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Histori */}
      <div className="border border-[#2e2a27] bg-[#191715] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-white">Log Histori (/history)</h2>
          <select
            value={filterItem}
            onChange={(e) => setFilterItem(e.target.value)}
            className="border border-[#38332e] bg-[#141312] px-3 py-1.5 font-mono text-xs text-[#edeae4]"
          >
            <option value="all">Semua bahan</option>
            {items.map((it) => (
              <option key={it.id} value={it.id}>
                {it.name}
              </option>
            ))}
          </select>
        </div>

        {visibleHistory.length === 0 ? (
          <p className="py-5 text-center font-mono text-xs text-[#8f877d]">
            Belum ada log di /history.
          </p>
        ) : (
          <div className="max-h-64 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#2b2825] font-mono uppercase text-[#8f877d]">
                  <th className="py-2 pr-4">Waktu</th>
                  <th className="py-2 px-4">Bahan</th>
                  <th className="py-2 px-4">Nilai</th>
                  <th className="py-2 pl-4">Selisih Pakai</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#23201d] font-mono">
                {[...visibleHistory]
                  .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
                  .slice(0, 30)
                  .map((log, idx) => (
                    <tr key={log.id || idx}>
                      <td className="py-2 pr-4 text-[#8f877d]">
                        {log.timestamp
                          ? new Date(log.timestamp).toLocaleString("id-ID")
                          : "-"}
                      </td>
                      <td className="py-2 px-4 text-white">{log.itemName || log.itemId}</td>
                      <td className="py-2 px-4 text-[#d6cfc5]">
                        {log.value} {log.unit || ""}
                      </td>
                      <td className="py-2 pl-4 text-amber-400">
                        {Number(log.usedDelta) > 0
                          ? `-${log.usedDelta} ${log.unit || ""}`
                          : "0"}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}