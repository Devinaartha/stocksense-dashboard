import React from "react";

const STATUS_CFG = {
  aman: {
    label: "AMAN",
    tag: "border-emerald-700/70 bg-emerald-950/60 text-emerald-300",
    bar: "bg-emerald-500",
    border: "border-[#2e2a27]",
  },
  menipis: {
    label: "MENIPIS",
    tag: "border-amber-700/70 bg-amber-950/60 text-amber-300",
    bar: "bg-amber-500",
    border: "border-amber-700/60",
  },
  habis: {
    label: "HABIS / KRITIS",
    tag: "border-red-700/70 bg-red-950/70 text-red-300",
    bar: "bg-red-500",
    border: "border-red-700/70",
  },
};

function getStatus(pct) {
  if (pct <= 15) return "habis";
  if (pct <= 40) return "menipis";
  return "aman";
}

export default function KitchenView({ items, isOnline, lastSeenText }) {
  const oliveItem =
    items.find(
      (item) =>
        item.id === "olive_oil" ||
        String(item.name || "").toLowerCase().includes("zaitun") ||
        String(item.name || "").toLowerCase().includes("olive")
    ) || {
      id: "olive_oil",
      name: "Minyak Zaitun",
      sensorType: "ultrasonic",
      currentValue: 0,
      capacity: 1000,
      percentage: 0,
      unit: "ml",
      rawReading: "-",
    };

  const otherItems = items.filter((item) => item.id !== oliveItem.id);
  const pct = Math.max(0, Math.min(100, Math.round(oliveItem.percentage ?? 0)));
  const st = STATUS_CFG[getStatus(pct)];

  return (
    <div className="space-y-5">
      {/* Baris status perangkat */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-[#2e2a27] bg-[#191715] px-4 py-3">
        <div className="flex items-center gap-3">
          <span
            className={`inline-block h-3 w-3 ${
              isOnline ? "bg-emerald-400" : "bg-red-500"
            }`}
          />
          <span className="text-sm font-semibold text-white">
            {isOnline ? "ESP32 Online" : "ESP32 Offline"}
          </span>
          <span className="font-mono text-xs text-[#8f877d]">
            update: {lastSeenText}
          </span>
        </div>
        <span className="font-mono text-xs uppercase tracking-wider text-[#8f877d]">
          Fokus Dapur: Minyak Zaitun
        </span>
      </div>

      {/* Kartu Utama Minyak Zaitun */}
      <div className={`border bg-[#191715] p-6 md:p-8 ${st.border}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="font-mono text-[11px] uppercase text-[#8f877d]">
              STASIUN UTAMA DAPUR &bull;{" "}
              {oliveItem.sensorType === "ultrasonic" ? "HC-SR04" : "HX711"}
            </span>
            <h2 className="mt-1 text-2xl font-bold text-white md:text-3xl">
              {oliveItem.name}
            </h2>
          </div>
          <span
            className={`border px-3 py-1 font-mono text-xs font-semibold ${st.tag}`}
          >
            {st.label}
          </span>
        </div>

        <div className="mt-8 flex flex-wrap items-baseline justify-between gap-6">
          <div className="font-mono text-6xl font-bold tracking-tight text-white md:text-7xl">
            {pct}
            <span className="text-3xl text-[#8f877d]">%</span>
          </div>

          <div className="text-left md:text-right">
            <div className="font-mono text-3xl font-semibold text-[#edeae4] md:text-4xl">
              {oliveItem.currentValue}{" "}
              <span className="text-lg font-normal text-[#8f877d]">
                {oliveItem.unit}
              </span>
            </div>
            <div className="mt-1 font-mono text-xs text-[#8f877d]">
              kapasitas wadah {oliveItem.capacity} {oliveItem.unit}
            </div>
          </div>
        </div>

        <div className="mt-6 h-4 w-full bg-[#272421]">
          <div
            className={`h-full transition-all duration-300 ${st.bar}`}
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#262320] pt-3.5 font-mono text-xs text-[#8f877d]">
          <span>bacaan sensor: {oliveItem.rawReading ?? "-"}</span>
          <span>menipis &le; 40% &bull; kritis &le; 15%</span>
        </div>
      </div>

      {/* Ringkasan Bahan Lain (Jika Ada di /current) */}
      {otherItems.length > 0 && (
        <div className="border border-[#262320] bg-[#161412] px-4 py-3">
          <div className="mb-2 font-mono text-[11px] uppercase text-[#7a7269]">
            Item lain di /current (detail lengkap di tab Manajer)
          </div>
          <div className="flex flex-wrap gap-2">
            {otherItems.map((other) => (
              <span
                key={other.id}
                className="border border-[#2a2724] bg-[#1c1a17] px-2.5 py-1 font-mono text-xs text-[#b5ada2]"
              >
                {other.name}: {Math.round(other.percentage ?? 0)}% ({other.currentValue}{" "}
                {other.unit})
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}