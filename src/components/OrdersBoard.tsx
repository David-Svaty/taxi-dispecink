import React, { useState } from "react";
import { Search, Phone, Trash2, EyeOff, Eye, Inbox, ArrowRight, Route } from "lucide-react";
import type { OnlineMember, OrderStatus, TaxiOrder } from "../types/dispatch";
import { normalizeDiacritics, sanitizeTelHref } from "../utils/dispatchLogic";

interface OrdersBoardProps {
  orders: TaxiOrder[];
  onlineMembers: OnlineMember[];
  activePreviewOrderId?: string | null;
  onPreviewOrderRoute: (order: TaxiOrder) => void;
  onUpdateOrderDriver: (orderId: string, driverName: string) => void;
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => void;
  onDeleteOrder: (orderId: string) => void;
}

const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; dot: string; text: string; rowBorder: string }
> = {
  new: {
    label: "Nová",
    dot: "bg-sky-400",
    text: "text-sky-300",
    rowBorder: "border-sky-400/35 bg-[#131822]",
  },
  assigned: {
    label: "Přiřazená",
    dot: "bg-indigo-400",
    text: "text-indigo-300",
    rowBorder: "border-indigo-400/30 bg-[#131720]",
  },
  enroute: {
    label: "Na cestě",
    dot: "bg-amber-400",
    text: "text-amber-300",
    rowBorder: "border-amber-400/35 bg-[#171612]",
  },
  done: {
    label: "Dokončená",
    dot: "bg-emerald-400",
    text: "text-emerald-300",
    rowBorder: "border-white/[0.07] bg-[#0E1117]",
  },
  cancelled: {
    label: "Zrušená",
    dot: "bg-rose-500",
    text: "text-rose-400",
    rowBorder: "border-white/[0.07] bg-[#0E1117] opacity-75",
  },
};

export const OrdersBoard: React.FC<OrdersBoardProps> = ({
  orders,
  onlineMembers,
  activePreviewOrderId,
  onPreviewOrderRoute,
  onUpdateOrderDriver,
  onUpdateOrderStatus,
  onDeleteOrder,
}) => {
  const [statusFilter, setStatusFilter] = useState<"all" | OrderStatus>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [hideFinished, setHideFinished] = useState(false);

  const tabs: Array<{ key: "all" | OrderStatus; label: string; count?: number }> = [
    { key: "all", label: "Vše", count: orders.length },
    { key: "new", label: "Nová", count: orders.filter((o) => o.status === "new").length },
    {
      key: "assigned",
      label: "Přiřazená",
      count: orders.filter((o) => o.status === "assigned").length,
    },
    {
      key: "enroute",
      label: "Na cestě",
      count: orders.filter((o) => o.status === "enroute").length,
    },
    { key: "done", label: "Dokončená", count: orders.filter((o) => o.status === "done").length },
    {
      key: "cancelled",
      label: "Zrušená",
      count: orders.filter((o) => o.status === "cancelled").length,
    },
  ];

  const searchNorm = normalizeDiacritics(searchQuery);
  const filtered = orders.filter((o) => {
    if (statusFilter !== "all" && o.status !== statusFilter) return false;
    if (hideFinished && (o.status === "done" || o.status === "cancelled")) return false;
    if (!searchNorm) return true;
    const hay = normalizeDiacritics(
      `${o.customerName} ${o.customerPhone} ${o.from} ${o.to} ${o.assignedDriver} ${o.note}`
    );
    return hay.includes(searchNorm);
  });

  return (
    <section
      aria-label="Přehled zakázek"
      className="rounded-2xl border border-white/[0.08] bg-[#11141A] p-4 sm:p-5 space-y-4"
    >
      {/* Header & Search controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-100 tracking-tight">Přehled zakázek</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Okamžité přiřazování řidičů, změna stavů a živá synchronizace
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="orderSearchInput"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Hledat zákazníka, trasu, řidiče…"
              aria-label="Hledat zakázku"
              className="w-full rounded-xl border border-white/10 bg-[#0D1015] pl-8 pr-3 py-2 text-xs font-medium text-slate-100 placeholder-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setHideFinished((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              hideFinished
                ? "border-amber-400/50 bg-amber-400/15 text-amber-300"
                : "border-white/10 bg-[#0D1015] text-slate-300 hover:bg-[#171B23]"
            }`}
          >
            {hideFinished ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>Skrýt dokončené</span>
          </button>
        </div>
      </div>

      {/* Segmented status filter bar */}
      <div
        role="tablist"
        aria-label="Filtr stavu zakázek"
        className="flex items-center gap-1 p-1 rounded-xl bg-[#0D1015] border border-white/[0.06] overflow-x-auto"
      >
        {tabs.map((t) => {
          const active = statusFilter === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setStatusFilter(t.key)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? "bg-amber-400 text-slate-950 font-bold"
                  : "text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]"
              }`}
            >
              <span>{t.label}</span>
              <span
                className={`font-mono tabular-nums text-[11px] ${
                  active ? "text-slate-900/80" : "text-slate-500"
                }`}
              >
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Orders queue */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/10 bg-[#0D1015] py-12 px-6 text-center space-y-2">
          <Inbox className="w-8 h-8 text-slate-600 mx-auto" />
          <p className="text-sm font-bold text-slate-300">Žádné zakázky k zobrazení</p>
          <p className="text-xs text-slate-500 max-w-xs mx-auto">
            {orders.length === 0
              ? "Zadejte první zakázku ve formuláři vlevo a ihned se zobrazí všem řidičům v místnosti."
              : "Upravte vyhledávání nebo přepněte filtr stavů."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((order) => {
            const st = ORDER_STATUS_META[order.status] || ORDER_STATUS_META.new;
            const telHref = sanitizeTelHref(order.customerPhone);
            const hasOfflineAssigned =
              Boolean(order.assignedDriver) &&
              !onlineMembers.some((m) => m.name === order.assignedDriver);

            return (
              <article
                key={order.id}
                className={`rounded-xl border p-4 space-y-3 transition-colors ${st.rowBorder}`}
              >
                {/* Top row: customer, phone, status, timestamp, km/min */}
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h3 className="text-sm sm:text-base font-bold text-slate-100">
                        {order.customerName}
                      </h3>

                      <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${st.text}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} aria-hidden="true" />
                        {st.label}
                      </span>

                      {order.customerPhone && (
                        telHref ? (
                          <a
                            href={telHref}
                            className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-sky-300 hover:text-sky-200 underline decoration-sky-400/35 underline-offset-2 transition-colors"
                          >
                            <Phone className="w-3 h-3" />
                            <span>{order.customerPhone}</span>
                          </a>
                        ) : (
                          <span className="text-xs text-slate-400">· {order.customerPhone}</span>
                        )
                      )}
                    </div>

                    <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                      Přijato {order.createdAtLabel || "—"}
                      {order.assignedDriver ? ` · Řidič: ${order.assignedDriver}` : ""}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="font-mono tabular-nums text-sm font-bold text-slate-100">
                      {Number(order.distanceKm || 0).toFixed(1)} km
                      <span className="text-slate-500 font-normal mx-1.5">·</span>
                      <span className="text-sky-400">~{Number(order.durationMin || 0)} min</span>
                    </p>
                  </div>
                </div>

                {/* Route summary strip (hairline separated, no nested card clutter) */}
                <div className="pt-2.5 border-t border-white/[0.06] grid grid-cols-1 sm:grid-cols-11 gap-2 items-center text-xs">
                  <div className="sm:col-span-5 min-w-0">
                    <span className="block text-[11px] font-semibold text-emerald-400">Odkud</span>
                    <span className="font-semibold text-slate-100 break-words">{order.from}</span>
                  </div>

                  <div className="hidden sm:flex sm:col-span-1 justify-center text-slate-600">
                    <ArrowRight className="w-4 h-4" />
                  </div>

                  <div className="sm:col-span-5 min-w-0">
                    <span className="block text-[11px] font-semibold text-sky-400">Kam</span>
                    <span className="font-semibold text-slate-100 break-words">{order.to}</span>
                  </div>
                </div>

                {order.note && (
                  <p className="text-xs text-slate-300 bg-[#090B0E]/60 rounded-lg px-3 py-2 border border-white/[0.05]">
                    Poznámka: {order.note}
                  </p>
                )}

                {/* Inline controls */}
                <div className="pt-2.5 border-t border-white/[0.06] flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <select
                      aria-label={`Přiřazený řidič pro ${order.customerName}`}
                      value={order.assignedDriver}
                      onChange={(e) => onUpdateOrderDriver(order.id, e.target.value)}
                      className="rounded-lg border border-white/10 bg-[#0D1015] px-2.5 py-1.5 text-xs font-semibold text-slate-100 focus:border-amber-400 focus:outline-none cursor-pointer"
                    >
                      <option value="">— Nepřiřazeno —</option>
                      {onlineMembers.map((m) => (
                        <option key={m.id} value={m.name}>
                          {m.name}
                        </option>
                      ))}
                      {hasOfflineAssigned && (
                        <option value={order.assignedDriver}>
                          {order.assignedDriver} (offline)
                        </option>
                      )}
                    </select>

                    <select
                      aria-label={`Stav zakázky pro ${order.customerName}`}
                      value={order.status}
                      onChange={(e) => onUpdateOrderStatus(order.id, e.target.value as OrderStatus)}
                      className="rounded-lg border border-white/10 bg-[#0D1015] px-2.5 py-1.5 text-xs font-semibold text-slate-100 focus:border-amber-400 focus:outline-none cursor-pointer"
                    >
                      <option value="new">Nová</option>
                      <option value="assigned">Přiřazená</option>
                      <option value="enroute">Na cestě</option>
                      <option value="done">Dokončená</option>
                      <option value="cancelled">Zrušená</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => onPreviewOrderRoute(order)}
                      aria-label={`Náhled trasy pro ${order.customerName}`}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        activePreviewOrderId === order.id
                          ? "border-amber-400/60 bg-amber-400/20 text-amber-200"
                          : "border-sky-400/30 bg-sky-400/10 hover:bg-sky-400/20 text-sky-300"
                      }`}
                    >
                      <Route className="w-3.5 h-3.5" />
                      <span>
                        {activePreviewOrderId === order.id ? "Na mapě" : "Náhled trasy"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteOrder(order.id)}
                      aria-label={`Smazat zakázku ${order.customerName}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/25 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1.5 text-xs font-semibold text-rose-300 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Smazat</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
