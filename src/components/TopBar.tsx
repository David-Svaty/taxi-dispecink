import React, { useEffect, useState } from "react";
import { Volume2, VolumeX, UserPlus, Shield, Settings, LogOut, Menu } from "lucide-react";
import type { CloudSyncMode, Member, PhotoMap, Room } from "../types/dispatch";
import { Avatar } from "./Avatar";

interface TopBarProps {
  rooms: Room[];
  activeRoomId: string;
  activeMember: Member | null;
  photoMap: PhotoMap;
  isAdmin: boolean;
  soundEnabled: boolean;
  cloudMode: CloudSyncMode;
  onlineCount: number;
  onChangeRoom: (roomId: string) => void;
  onToggleSound: () => void;
  onOpenAddMember: () => void;
  onOpenAdmin: () => void;
  onOpenSettings: () => void;
  onLogoutAll: () => void;
  onToggleMobileFleet: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  rooms,
  activeRoomId,
  activeMember,
  photoMap,
  isAdmin,
  soundEnabled,
  cloudMode,
  onlineCount,
  onChangeRoom,
  onToggleSound,
  onOpenAddMember,
  onOpenAdmin,
  onOpenSettings,
  onLogoutAll,
  onToggleMobileFleet,
}) => {
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString("cs-CZ")
  );

  useEffect(() => {
    const id = setInterval(() => {
      setClockText(new Date().toLocaleTimeString("cs-CZ"));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#090B0E]/92 backdrop-blur-md">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
        {/* Zone 1: Brand + Active Room Switcher */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={onToggleMobileFleet}
            aria-label="Otevřít seznam řidičů"
            className="xl:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-white/10 bg-[#11141A] text-slate-200 hover:bg-[#171B23] shrink-0 cursor-pointer"
          >
            <Menu className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-md bg-amber-400 text-slate-950 font-extrabold text-xs flex items-center justify-center tracking-tight shrink-0">
              TX
            </div>
            <span className="font-extrabold text-xs sm:text-base tracking-tight text-slate-100 truncate">
              <span className="sm:hidden">DISPEČINK</span>
              <span className="hidden sm:inline">TAXI DISPEČINK PRO</span>
            </span>
          </div>

          <span className="hidden md:inline text-slate-600 shrink-0" aria-hidden="true">
            /
          </span>

          <div className="hidden sm:flex items-center gap-1.5 shrink-0">
            <label htmlFor="headerRoomSelect" className="sr-only">
              Aktivní dispečerská místnost
            </label>
            <select
              id="headerRoomSelect"
              value={activeRoomId}
              onChange={(e) => onChangeRoom(e.target.value)}
              className="rounded-lg border border-white/10 bg-[#11141A] hover:border-white/20 px-2.5 py-1.5 text-xs font-semibold text-slate-100 focus:border-amber-400 focus:outline-none cursor-pointer"
            >
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Zone 2: Live Clock & Sync Status (desktop) */}
        <div className="hidden xl:flex items-center gap-4 text-xs text-slate-400 whitespace-nowrap shrink-0">
          <span className="font-mono tabular-nums font-semibold text-slate-200">
            {clockText}
          </span>
          <span aria-hidden="true" className="text-slate-700">
            ·
          </span>
          <span
            className={
              cloudMode === "online"
                ? "text-emerald-400 font-medium"
                : cloudMode === "syncing"
                ? "text-amber-400 font-medium"
                : "text-slate-400 font-medium"
            }
          >
            {cloudMode === "online"
              ? "Živě"
              : cloudMode === "syncing"
              ? "Synchronizuji"
              : "Lokální"}
          </span>
          <span aria-hidden="true" className="text-slate-700">
            ·
          </span>
          <span className="text-slate-300">
            <strong className="font-semibold text-slate-100">{activeMember?.name || "—"}</strong>
            {isAdmin ? " · Správce" : ""}
            {" · "}
            <span className="font-mono tabular-nums">{onlineCount}</span> online
          </span>
        </div>

        {/* Zone 3: Single-line action toolbar */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleSound}
            title={soundEnabled ? "Ztlumit zvukové upozornění" : "Zapnout zvukové upozornění"}
            aria-label={soundEnabled ? "Zvuk zapnut" : "Zvuk vypnut"}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2 sm:px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              soundEnabled
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/15"
                : "border-white/10 bg-[#11141A] text-slate-400 hover:text-slate-200"
            }`}
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span className="hidden md:inline">{soundEnabled ? "Zvuk" : "Ticho"}</span>
          </button>

          <button
            type="button"
            onClick={onOpenAddMember}
            aria-label="Přihlásit člena"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#11141A] hover:bg-[#171B23] px-2 sm:px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">Přihlásit člena</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              aria-label="Správa"
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-400/10 hover:bg-amber-400/20 px-2 sm:px-2.5 py-1.5 text-xs font-semibold text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Správa</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Nastavení"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#11141A] hover:bg-[#171B23] px-2 sm:px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5 text-slate-400" />
            <span className="hidden md:inline">Nastavení</span>
          </button>

          {activeMember && (
            <div className="hidden sm:flex items-center pl-1">
              <Avatar
                member={activeMember}
                photoUrl={photoMap[activeMember.id]}
                size="xs"
                onlineStatus={activeMember.status}
              />
            </div>
          )}

          <button
            type="button"
            onClick={onLogoutAll}
            title="Odhlásit celou směnu na tomto zařízení"
            aria-label="Odhlásit směnu"
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-2 sm:px-2.5 py-1.5 text-xs font-semibold text-rose-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Odhlásit</span>
          </button>
        </div>
      </div>
    </header>
  );
};
