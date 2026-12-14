import React, { useEffect, useMemo, useState } from "react";
import { db, ref, onValue, push } from "./firebase";
import KitchenView from "./components/KitchenView";
import ManagerView from "./components/ManagerView";

const DEFAULT_ITEMS = [
  {
    id: "wheat_flour",
    name: "Tepung Terigu",
    sensorType: "loadcell",
    currentValue: 1850,
    capacity: 2500,
    percentage: 74,
    unit: "g",
    rawReading: "1850 g",
    pricePerUnit: 15,
  },
  {
    id: "olive_oil",
    name: "Minyak Zaitun",
    sensorType: "ultrasonic",
    currentValue: 220,
    capacity: 1000,
    percentage: 22,
    unit: "ml",
    rawReading: "11.4 cm",
    pricePerUnit: 240,
  },
  {
    id: "saffron_grade",
    name: "Saffron Premium",
    sensorType: "loadcell",
    currentValue: 12,
    capacity: 100,
    percentage: 12,
    unit: "g",
    rawReading: "12 g",
    pricePerUnit: 65000,
  },
  {
    id: "salmon_sashimi",
    name: "Salmon Sashimi Grade",
    sensorType: "loadcell",
    currentValue: 1400,
    capacity: 3000,
    percentage: 47,
    unit: "g",
    rawReading: "1400 g",
    pricePerUnit: 320,
  },
];

export default function App() {
  const [activeTab, setActiveTab] = useState("kitchen");
  const [currentData, setCurrentData] = useState(null);
  const [historyList, setHistoryList] = useState([]);
  const [heartbeat, setHeartbeat] = useState(null);
  const [prices, setPrices] = useState({
    wheat_flour: 15,
    olive_oil: 240,
    saffron_grade: 65000,
    salmon_sashimi: 320,
  });

  useEffect(() => {
    const currentRef = ref(db, "/current");
    return onValue(currentRef, (snap) => {
      setCurrentData(snap.val());
    });
  }, []);

  useEffect(() => {
    const historyRef = ref(db, "/history");
    return onValue(historyRef, (snap) => {
      const val = snap.val();
      if (!val) {
        setHistoryList([]);
        return;
      }
      const parsed = Object.entries(val).map(([key, entry]) => ({
        id: key,
        ...entry,
      }));
      setHistoryList(parsed);
    });
  }, []);

  useEffect(() => {
    const hbRef = ref(db, "/heartbeat");
    return onValue(hbRef, (snap) => {
      setHeartbeat(snap.val());
    });
  }, []);

  const items = useMemo(() => {
    if (!currentData) return DEFAULT_ITEMS;

    if (Array.isArray(currentData)) {
      return currentData.filter(Boolean).map((item, idx) => ({
        id: item.id || `item_${idx}`,
        name: item.name || `Bahan ${idx + 1}`,
        sensorType: item.sensorType || "loadcell",
        currentValue: Number(item.currentValue ?? item.weight ?? 0),
        capacity: Number(item.capacity ?? 1000),
        percentage:
          item.percentage ??
          Math.round(
            ((Number(item.currentValue ?? 0)) / Math.max(1, Number(item.capacity ?? 1000))) * 100
          ),
        unit: item.unit || "g",
        rawReading: item.rawReading ?? "-",
        pricePerUnit: item.pricePerUnit ?? 0,
      }));
    }

    if (typeof currentData === "object") {
      return Object.entries(currentData).map(([key, item]) => ({
        id: key,
        name: item.name || key,
        sensorType: item.sensorType || "loadcell",
        currentValue: Number(item.currentValue ?? item.weight ?? 0),
        capacity: Number(item.capacity ?? 1000),
        percentage:
          item.percentage ??
          Math.round(
            ((Number(item.currentValue ?? 0)) / Math.max(1, Number(item.capacity ?? 1000))) * 100
          ),
        unit: item.unit || "g",
        rawReading: item.rawReading ?? "-",
        pricePerUnit: item.pricePerUnit ?? 0,
      }));
    }

    return DEFAULT_ITEMS;
  }, [currentData]);

  const { isOnline, lastSeenText } = useMemo(() => {
    const rawTs =
      typeof heartbeat === "object" && heartbeat !== null ? heartbeat.timestamp : heartbeat;
    if (!rawTs) return { isOnline: false, lastSeenText: "Belum ada sinyal" };

    const tsMs = rawTs < 1e12 ? rawTs * 1000 : rawTs;
    const diffSec = Math.floor((Date.now() - tsMs) / 1000);
    return {
      isOnline: diffSec >= 0 && diffSec <= 20,
      lastSeenText: new Date(tsMs).toLocaleTimeString("id-ID"),
    };
  }, [heartbeat]);

  const handlePriceChange = (id, newPrice) => {
    setPrices((prev) => ({ ...prev, [id]: newPrice }));
  };

  const handleSimulateLog = async () => {
    const now = Date.now();
    for (const item of items) {
      await push(ref(db, "/history"), {
        itemId: item.id,
        itemName: item.name,
        value: item.currentValue,
        unit: item.unit,
        usedDelta: 0,
        timestamp: now,
      });
    }
  };

  return (
    <div className="min-h-screen bg-[#141312] text-[#edeae4]">
      <header className="border-b border-[#2b2825] bg-[#191715]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="h-2.5 w-2.5 bg-amber-500" />
              <h1 className="text-lg font-bold tracking-tight text-white">StockSense</h1>
              <span className="border border-[#332f2b] bg-[#221f1c] px-2 py-0.5 font-mono text-[11px] text-[#a8a096]">
                DAPUR &amp; STOK
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#968e84]">
              Pemantauan bahan baku — ESP32, HX711 &amp; HC-SR04
            </p>
          </div>

          <div className="flex border border-[#332f2b] bg-[#141312]">
            <button
              onClick={() => setActiveTab("kitchen")}
              className={`px-4 py-2 text-sm font-semibold transition ${
                activeTab === "kitchen"
                  ? "bg-amber-500 text-[#141312]"
                  : "text-[#b5ada2] hover:bg-[#221f1c] hover:text-white"
              }`}
            >
              Dapur
            </button>
            <button
              onClick={() => setActiveTab("manager")}
              className={`border-l border-[#332f2b] px-4 py-2 text-sm font-semibold transition ${
                activeTab === "manager"
                  ? "bg-[#edeae4] text-[#141312]"
                  : "text-[#b5ada2] hover:bg-[#221f1c] hover:text-white"
              }`}
            >
              Manajer
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-6">
        {activeTab === "kitchen" ? (
          <KitchenView items={items} isOnline={isOnline} lastSeenText={lastSeenText} />
        ) : (
          <ManagerView
            items={items}
            historyList={historyList}
            prices={prices}
            onPriceChange={handlePriceChange}
            onSimulateLog={handleSimulateLog}
          />
        )}
      </main>
    </div>
  );
}