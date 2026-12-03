import React, { useState } from "react";
import { Eye, EyeOff, Copy, Check, ArrowRight, Radio, ShieldCheck, Navigation } from "lucide-react";
import type { CloudSyncMode, Member, OnlineMember, PhotoMap } from "../types/dispatch";
import { ADMIN_NAME, DEFAULT_ROOM_NAME, normalizeDiacritics } from "../utils/dispatchLogic";
import { Avatar } from "./Avatar";

interface LoginScreenProps {
  members: Member[];
  onlineMembers: OnlineMember[];
  photoMap: PhotoMap;
  cloudMode: CloudSyncMode;
  activeRoomName: string;
  initialDriverName: string;
  onLogin: (driverName: string, password: string) => Promise<string | null>;
  onCopyInvite: (driverName: string) => Promise<boolean>;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  members,
  onlineMembers,
  photoMap,
  cloudMode,
  activeRoomName,
  initialDriverName,
  onLogin,
  onCopyInvite,
}) => {
  const [userName, setUserName] = useState(initialDriverName);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [inviteDriver, setInviteDriver] = useState(initialDriverName);
  const [inviteManualEdit, setInviteManualEdit] = useState(false);
  const [inviteCopied, setInviteCopied] = useState(false);

  const onlineMap = new Map(onlineMembers.map((m) => [m.id, m]));
  const selectedNorm = normalizeDiacritics(userName);

  const handleSelectDriver = (name: string) => {
    setUserName(name);
    if (!inviteManualEdit) {
      setInviteDriver(name);
    }
    setErrorMsg(null);
  };

  const handleUserInputChange = (val: string) => {
    setUserName(val);
    if (!inviteManualEdit) {
      setInviteDriver(val);
    }
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userName.trim()) {
      setErrorMsg("Vyberte řidiče ze seznamu nebo zadejte jméno.");
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    const err = await onLogin(userName.trim(), password);
    setSubmitting(false);
    if (err) {
      setErrorMsg(err);
    } else {
      setPassword("");
    }
  };

  const handleInviteCopy = async () => {
    const target = inviteDriver.trim() || userName.trim();
    const ok = await onCopyInvite(target);
    if (ok) {
      setInviteCopied(true);
      setTimeout(() => setInviteCopied(false), 3000);
    }
  };

  return (
    <main className="min-h-screen bg-[#090B0E] text-slate-100 flex items-stretch">
      <div className="w-full max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-12 min-h-screen">
        {/* Left architectural briefing column */}
        <section className="lg:col-span-6 xl:col-span-7 flex flex-col justify-between p-6 sm:p-10 lg:p-14 border-b lg:border-b-0 lg:border-r border-white/[0.07] bg-[#0B0E13]">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-amber-400 text-slate-950 font-extrabold text-sm flex items-center justify-center tracking-tight">
                TX
              </div>
              <span className="text-base font-extrabold tracking-tight text-slate-100 whitespace-nowrap">
                TAXI DISPEČINK PRO
              </span>
            </div>

            <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
              <Radio
                className={`w-3.5 h-3.5 ${
                  cloudMode === "online"
                    ? "text-emerald-400"
                    : cloudMode === "syncing"
                    ? "text-amber-400"
                    : "text-slate-500"
                }`}
              />
              <span>
                {cloudMode === "online"
                  ? "Firebase živě"
                  : cloudMode === "syncing"
                  ? "Synchronizuji…"
                  : "Lokální režim"}
              </span>
            </div>
          </div>

          <div className="my-10 lg:my-0 max-w-xl space-y-6">
            <div className="space-y-3">
              <p className="text-xs font-semibold tracking-wide text-amber-400">
                Dispečerský terminál · {activeRoomName || DEFAULT_ROOM_NAME}
              </p>
              <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-extrabold tracking-tight text-slate-50 leading-[1.12] [text-wrap:balance]">
                Přehledný dispečink pro vaši flotilu v reálném čase
              </h1>
              <p className="text-sm sm:text-base text-slate-400 leading-relaxed max-w-lg">
                Příjem zakázek s automatickým odhadem vzdálenosti a času jízdy, živé sledování dostupnosti řidičů a okamžitá synchronizace napříč všemi zařízeními.
              </p>
            </div>

            {/* Clean unboxed fleet summary strip */}
            <div className="pt-6 border-t border-white/[0.08] grid grid-cols-3 gap-6">
              <div>
                <p className="text-xs text-slate-400 font-medium">Řidiči v týmu</p>
                <p className="font-mono tabular-nums text-2xl font-bold text-slate-100 mt-1">
                  {members.length}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400 font-medium">Aktuálně online</p>
                <p className="font-mono tabular-nums text-2xl font-bold text-emerald-400 mt-1">
                  {onlineMembers.length}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400 font-medium">Aktivní místnost</p>
                <p className="text-sm font-bold text-slate-200 mt-2 truncate">
                  {activeRoomName || DEFAULT_ROOM_NAME}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 text-xs text-slate-500 pt-4 border-t border-white/[0.06]">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-slate-400" />
              <span>Chráněno individuálním heslem pro každého člena</span>
            </div>
            <div className="hidden sm:flex items-center gap-1.5 text-slate-400">
              <Navigation className="w-3.5 h-3.5 text-amber-400" />
              <span>Jizerské hory &amp; ČR</span>
            </div>
          </div>
        </section>

        {/* Right sign-in panel */}
        <section className="lg:col-span-6 xl:col-span-5 flex items-center justify-center p-6 sm:p-10 lg:p-12 bg-[#090B0E]">
          <div className="w-full max-w-md space-y-6">
            <div>
              <h2 className="text-xl font-bold text-slate-50 tracking-tight">
                Přihlášení do směny
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Kliknutím vyberte řidiče ze seznamu nebo zadejte své jméno a heslo.
              </p>
            </div>

            {/* Driver quick picker */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-300">Řidiči v systému</span>
                <span className="font-mono tabular-nums text-slate-400">
                  {onlineMembers.length} online / {members.length} celkem
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto pr-1">
                {members.map((m) => {
                  const isSelected = Boolean(selectedNorm && normalizeDiacritics(m.name) === selectedNorm);
                  const onlineEntry = onlineMap.get(m.id);
                  const isOnline = Boolean(onlineEntry);

                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleSelectDriver(m.name)}
                      className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? "border-amber-400 bg-amber-400/10 text-slate-50"
                          : "border-white/[0.08] bg-[#11141A] hover:border-white/20 hover:bg-[#161A22] text-slate-200"
                      }`}
                    >
                      <Avatar
                        member={m}
                        photoUrl={photoMap[m.id]}
                        size="sm"
                        onlineStatus={onlineEntry?.status || null}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold truncate text-slate-100">{m.name}</p>
                        <p className="text-[11px] text-slate-400 truncate mt-0.5">
                          {isOnline
                            ? `Online · ${onlineEntry?.roomName || DEFAULT_ROOM_NAME}`
                            : m.name === ADMIN_NAME
                            ? "Hlavní správce"
                            : "Připraven"}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 pt-4 border-t border-white/[0.08]" noValidate>
              <div>
                <label
                  htmlFor="loginUserInput"
                  className="block text-xs font-semibold text-slate-300 mb-1.5"
                >
                  Jméno řidiče
                </label>
                <input
                  id="loginUserInput"
                  type="text"
                  list="registeredMembersDatalist"
                  autoComplete="username"
                  value={userName}
                  onChange={(e) => handleUserInputChange(e.target.value)}
                  placeholder="Vyberte řidiče výše nebo napište jméno"
                  className="w-full rounded-xl border border-white/10 bg-[#11141A] px-3.5 py-2.5 text-sm font-semibold text-slate-100 placeholder-slate-500 focus:border-amber-400 focus:outline-none transition-colors"
                />
                <datalist id="registeredMembersDatalist">
                  {members.map((m) => (
                    <option key={m.id} value={m.name} />
                  ))}
                </datalist>
              </div>

              <div>
                <label
                  htmlFor="loginPasswordInput"
                  className="block text-xs font-semibold text-slate-300 mb-1.5"
                >
                  Přístupové heslo
                </label>
                <div className="relative">
                  <input
                    id="loginPasswordInput"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setErrorMsg(null);
                    }}
                    placeholder="Zadejte přístupové heslo"
                    className="w-full rounded-xl border border-white/10 bg-[#11141A] px-3.5 py-2.5 pr-11 text-sm font-medium text-slate-100 placeholder-slate-500 focus:border-amber-400 focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Skrýt heslo" : "Zobrazit heslo"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:text-slate-100 hover:bg-white/5 transition-colors cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-200"
                >
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 px-5 py-3 text-sm font-bold text-slate-950 transition-colors cursor-pointer"
              >
                <span>{submitting ? "Ověřuji…" : "Přihlásit se do dispečinku"}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {/* Invite link section */}
            <div className="pt-4 border-t border-white/[0.08] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="inviteDriverInput"
                  className="text-xs font-semibold text-slate-400"
                >
                  Pozvánka k přihlášení přes řidiče
                </label>
                {inviteCopied && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                    <Check className="w-3.5 h-3.5" />
                    Zkopírováno
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <input
                  id="inviteDriverInput"
                  type="text"
                  list="registeredMembersDatalist"
                  value={inviteDriver}
                  onChange={(e) => {
                    setInviteDriver(e.target.value);
                    setInviteManualEdit(Boolean(e.target.value.trim()));
                  }}
                  placeholder="Vybraný řidič pro pozvánku"
                  className="flex-1 min-w-0 rounded-xl border border-white/10 bg-[#11141A] px-3 py-2 text-xs font-semibold text-slate-200 placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleInviteCopy}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#161A22] hover:bg-[#1E2430] px-3.5 py-2 text-xs font-semibold text-slate-200 transition-colors shrink-0 whitespace-nowrap cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-sky-400" />
                  <span>Kopírovat pozvánku</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
};
