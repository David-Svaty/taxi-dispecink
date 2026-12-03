import React from "react";
import {
  UserPlus,
  Copy,
  LogOut,
  ArrowRightLeft,
  LocateFixed,
  LocateOff,
  MapPin,
} from "lucide-react";
import type {
  DriverStatus,
  GpsTrackingStatus,
  Member,
  OnlineMember,
  PhotoMap,
} from "../types/dispatch";
import {
  ADMIN_NAME,
  DEFAULT_ROOM_NAME,
  formatLocationAgeLabel,
  hasValidDriverLocation,
} from "../utils/dispatchLogic";
import { Avatar } from "./Avatar";

interface FleetSidebarProps {
  onlineMembers: OnlineMember[];
  activeMember: Member | null;
  photoMap: PhotoMap;
  focusedDriverId?: string | null;
  gpsEnabled?: boolean;
  gpsStatus?: GpsTrackingStatus;
  onSetStatus: (memberId: string, status: DriverStatus) => void;
  onSwitchMember: (memberId: string) => void;
  onLogoutMember: (memberId: string) => void;
  onInviteMember: (driverName: string) => void;
  onOpenAddMember: () => void;
  onFocusDriver?: (memberId: string) => void;
  onToggleGps?: () => void;
}

const STATUS_META: Record<
  DriverStatus,
  { label: string; dot: string; text: string; surface: string }
> = {
  free: {
    label: "Volný",
    dot: "bg-emerald-400",
    text: "text-emerald-300",
    surface: "border-emerald-500/30 bg-emerald-500/[0.06]",
  },
  busy: {
    label: "Na cestě",
    dot: "bg-amber-400",
    text: "text-amber-300",
    surface: "border-amber-400/35 bg-amber-400/[0.07]",
  },
  break: {
    label: "Pauza",
    dot: "bg-rose-500",
    text: "text-rose-300",
    surface: "border-rose-500/30 bg-rose-500/[0.06]",
  },
};

export const FleetSidebar: React.FC<FleetSidebarProps> = ({
  onlineMembers,
  activeMember,
  photoMap,
  focusedDriverId,
  gpsEnabled = true,
  gpsStatus = "requesting",
  onSetStatus,
  onSwitchMember,
  onLogoutMember,
  onInviteMember,
  onOpenAddMember,
  onFocusDriver,
  onToggleGps,
}) => {
  return (
    <section
      aria-label="Přihlášení řidiči"
      className="rounded-2xl border border-white/[0.08] bg-[#11141A] p-4 sm:p-5 space-y-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-100 tracking-tight">
            Přihlášení řidiči
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {onlineMembers.length} online napříč zařízeními
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenAddMember}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#171B23] hover:bg-[#1E2430] px-2.5 py-1.5 text-xs font-semibold text-emerald-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span>Přihlásit dalšího</span>
        </button>
      </div>

      {onlineMembers.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/10 bg-[#0D1015] p-6 text-center space-y-2">
          <p className="text-xs font-semibold text-slate-300">
            Aktuálně není přihlášený žádný řidič
          </p>
          <p className="text-xs text-slate-500">
            Přihlaste řidiče do směny tlačítkem výše.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {onlineMembers.map((member) => {
            const st = STATUS_META[member.status] || STATUS_META.free;
            const isCurrent = Boolean(
              member.isLocal && activeMember && member.id === activeMember.id
            );
            const hasLoc = hasValidDriverLocation(member.location);
            const isFocused = focusedDriverId === member.id;

            return (
              <div
                key={member.id}
                className={`rounded-xl border p-3.5 transition-colors ${st.surface} ${
                  isCurrent ? "ring-1 ring-sky-400/50" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      member={member}
                      photoUrl={photoMap[member.id]}
                      size="md"
                      onlineStatus={member.status}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-slate-100 truncate">
                          {member.name}
                        </span>
                        <span className={`inline-flex items-center gap-1 text-xs font-semibold ${st.text}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} aria-hidden="true" />
                          {st.label}
                        </span>
                      </div>

                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        {[
                          member.name === ADMIN_NAME ? "Správce" : null,
                          isCurrent ? "Aktivní profil" : null,
                          member.isLocal
                            ? "Toto zařízení"
                            : `Jiné zařízení · ${member.roomName || DEFAULT_ROOM_NAME}`,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>

                      {/* Real-time GPS location line */}
                      <div className="mt-1 flex items-center gap-2 flex-wrap">
                        {hasLoc && member.location ? (
                          <button
                            type="button"
                            onClick={() => onFocusDriver?.(member.id)}
                            className={`inline-flex items-center gap-1 text-[11px] font-mono transition-colors cursor-pointer ${
                              isFocused
                                ? "text-sky-300 font-bold"
                                : "text-emerald-300 hover:text-emerald-200"
                            }`}
                          >
                            <MapPin className="w-3 h-3 shrink-0" />
                            <span>
                              GPS {member.location.lat.toFixed(4)}, {member.location.lng.toFixed(4)}
                              {member.location.accuracy !== undefined
                                ? ` (±${member.location.accuracy}m)`
                                : ""}{" "}
                              · {formatLocationAgeLabel(member.location.updatedAt)}
                            </span>
                          </button>
                        ) : member.isLocal && onToggleGps ? (
                          <button
                            type="button"
                            onClick={onToggleGps}
                            className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-amber-300 transition-colors cursor-pointer"
                          >
                            {gpsEnabled ? (
                              <LocateFixed className="w-3 h-3 text-amber-400" />
                            ) : (
                              <LocateOff className="w-3 h-3 text-slate-500" />
                            )}
                            <span>
                              {!gpsEnabled
                                ? "GPS pozastaveno (zapnout)"
                                : gpsStatus === "denied"
                                ? "GPS zakázáno prohlížečem"
                                : "Čekám na GPS signál…"}
                            </span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-500">Bez aktivní GPS polohy</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Segmented driver status switcher + quick actions */}
                <div className="mt-3 pt-2.5 border-t border-white/[0.07] flex items-center justify-between gap-2 flex-wrap">
                  <div
                    role="group"
                    aria-label={`Stav řidiče ${member.name}`}
                    className="inline-flex items-center rounded-lg bg-[#090B0E]/80 p-0.5 border border-white/[0.06]"
                  >
                    {(["free", "busy", "break"] as DriverStatus[]).map((key) => {
                      const active = member.status === key;
                      const label =
                        key === "free" ? "Volný" : key === "busy" ? "Na cestě" : "Pauza";
                      const activeCls =
                        key === "free"
                          ? "bg-emerald-500 text-slate-950"
                          : key === "busy"
                          ? "bg-amber-400 text-slate-950"
                          : "bg-rose-500 text-white";

                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => onSetStatus(member.id, key)}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                            active
                              ? activeCls
                              : "text-slate-400 hover:text-slate-100"
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onInviteMember(member.name)}
                      title={`Zkopírovat pozvánku přes ${member.name}`}
                      aria-label={`Pozvat přes ${member.name}`}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-sky-300 hover:bg-sky-400/10 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Pozvat</span>
                    </button>

                    {member.isLocal && !isCurrent && (
                      <button
                        type="button"
                        onClick={() => onSwitchMember(member.id)}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <ArrowRightLeft className="w-3 h-3" />
                        <span>Přepnout</span>
                      </button>
                    )}

                    {member.isLocal && (
                      <button
                        type="button"
                        onClick={() => onLogoutMember(member.id)}
                        aria-label={`Odhlásit ${member.name}`}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/15 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <LogOut className="w-3 h-3" />
                        <span>Odhlásit</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
