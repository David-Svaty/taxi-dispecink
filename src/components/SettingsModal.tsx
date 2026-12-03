import React, { useEffect, useState } from "react";
import { X, Camera, Trash2, Volume2, Download, Upload } from "lucide-react";
import type { Member, PhotoMap } from "../types/dispatch";
import { getInitials } from "../utils/dispatchLogic";
import { readImageFileAsDataUrl } from "../services/firebaseSync";

interface SettingsModalProps {
  open: boolean;
  loggedMembers: Member[];
  activeMember: Member | null;
  photoMap: PhotoMap;
  soundEnabled: boolean;
  onClose: () => void;
  onSavePhoto: (memberId: string, dataUrl: string) => Promise<void>;
  onChangePassword: (
    userName: string,
    currentPwd: string,
    newPwd: string,
    confirmPwd: string
  ) => Promise<{ ok: boolean; message: string }>;
  onToggleSound: (enabled: boolean) => Promise<void>;
  onTestChime: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => Promise<void>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  loggedMembers,
  activeMember,
  photoMap,
  soundEnabled,
  onClose,
  onSavePhoto,
  onChangePassword,
  onToggleSound,
  onTestChime,
  onExportJson,
  onImportJson,
}) => {
  const [photoTargetId, setPhotoTargetId] = useState("");
  const [pendingPhoto, setPendingPhoto] = useState("");

  const [pwdUser, setPwdUser] = useState("");
  const [pwdCurrent, setPwdCurrent] = useState("");
  const [pwdNew, setPwdNew] = useState("");
  const [pwdConfirm, setPwdConfirm] = useState("");
  const [pwdStatus, setPwdStatus] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    const defaultId = activeMember?.id || loggedMembers[0]?.id || "";
    const defaultName = activeMember?.name || loggedMembers[0]?.name || "";
    setPhotoTargetId(defaultId);
    setPendingPhoto(photoMap[defaultId] || "");
    setPwdUser(defaultName);
    setPwdCurrent("");
    setPwdNew("");
    setPwdConfirm("");
    setPwdStatus(null);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, activeMember, loggedMembers, photoMap, onClose]);

  if (!open) return null;

  const targetMember = loggedMembers.find((m) => m.id === photoTargetId);

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readImageFileAsDataUrl(file);
      setPendingPhoto(dataUrl);
    } catch {
      // Handled gracefully
    }
    e.target.value = "";
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await onChangePassword(pwdUser, pwdCurrent, pwdNew, pwdConfirm);
    setPwdStatus(res);
    if (res.ok) {
      setPwdCurrent("");
      setPwdNew("");
      setPwdConfirm("");
    }
  };

  const handleImportChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await onImportJson(file);
    e.target.value = "";
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settingsModalTitle"
      className="fixed inset-0 z-50 overflow-y-auto bg-black/75 backdrop-blur-sm p-4 flex items-center justify-center"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-2xl border border-white/10 bg-[#11141A] p-6 shadow-2xl space-y-6 my-8">
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h3 id="settingsModalTitle" className="text-lg font-bold text-slate-100">
              Nastavení profilu a dispečinku
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Profilová fotka, změna hesla, zvukové upozornění a JSON záloha
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zavřít nastavení"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Profile photo */}
        <div className="space-y-3 pb-5 border-b border-white/[0.08]">
          <h4 className="text-sm font-bold text-amber-400">Profilová fotka</h4>
          <div className="flex items-center gap-4 flex-wrap">
            <div className="w-16 h-16 rounded-2xl border border-white/10 bg-[#0D1015] flex items-center justify-center font-bold text-base text-slate-200 overflow-hidden shrink-0">
              {pendingPhoto ? (
                <img
                  src={pendingPhoto}
                  alt={targetMember?.name || "Profil"}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>{getInitials(targetMember?.name || "?")}</span>
              )}
            </div>

            <div className="flex-1 min-w-[200px] space-y-2.5">
              <select
                aria-label="Vybrat uživatele pro změnu profilové fotky"
                value={photoTargetId}
                onChange={(e) => {
                  setPhotoTargetId(e.target.value);
                  setPendingPhoto(photoMap[e.target.value] || "");
                }}
                className="w-full rounded-xl border border-white/10 bg-[#0D1015] px-3 py-2 text-xs font-semibold text-slate-100 focus:border-amber-400 focus:outline-none"
              >
                {loggedMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-2 flex-wrap">
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#171B23] hover:bg-[#1E2430] px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors cursor-pointer">
                  <Camera className="w-3.5 h-3.5" />
                  <span>Vybrat fotku</span>
                  <input type="file" accept="image/*" onChange={handlePhotoFileChange} className="hidden" />
                </label>

                <button
                  type="button"
                  onClick={() => setPendingPhoto("")}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-300 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Odstranit</span>
                </button>

                <button
                  type="button"
                  onClick={() => photoTargetId && onSavePhoto(photoTargetId, pendingPhoto)}
                  className="rounded-lg bg-amber-400 hover:bg-amber-300 px-4 py-1.5 text-xs font-bold text-slate-950 transition-colors cursor-pointer"
                >
                  Uložit fotku
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Password change */}
        <div className="space-y-3 pb-5 border-b border-white/[0.08]">
          <h4 className="text-sm font-bold text-sky-400">Změna hesla</h4>
          <form onSubmit={handlePasswordSubmit} className="space-y-3" noValidate>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="pwdUserSelect" className="block text-xs font-semibold text-slate-300 mb-1">
                  Účet
                </label>
                <select
                  id="pwdUserSelect"
                  value={pwdUser}
                  onChange={(e) => setPwdUser(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0D1015] px-3 py-2 text-xs font-semibold text-slate-100 focus:border-sky-400 focus:outline-none"
                >
                  {loggedMembers.map((m) => (
                    <option key={m.id} value={m.name}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="pwdCurrentInput" className="block text-xs font-semibold text-slate-300 mb-1">
                  Stávající heslo
                </label>
                <input
                  id="pwdCurrentInput"
                  type="password"
                  value={pwdCurrent}
                  onChange={(e) => setPwdCurrent(e.target.value)}
                  placeholder="Zadejte stávající heslo"
                  className="w-full rounded-xl border border-white/10 bg-[#0D1015] px-3 py-2 text-xs font-medium text-slate-100 placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="pwdNewInput" className="block text-xs font-semibold text-slate-300 mb-1">
                  Nové heslo (min. 4 znaky)
                </label>
                <input
                  id="pwdNewInput"
                  type="password"
                  value={pwdNew}
                  onChange={(e) => setPwdNew(e.target.value)}
                  placeholder="Nové heslo"
                  className="w-full rounded-xl border border-white/10 bg-[#0D1015] px-3 py-2 text-xs font-medium text-slate-100 placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="pwdConfirmInput" className="block text-xs font-semibold text-slate-300 mb-1">
                  Potvrzení nového hesla
                </label>
                <input
                  id="pwdConfirmInput"
                  type="password"
                  value={pwdConfirm}
                  onChange={(e) => setPwdConfirm(e.target.value)}
                  placeholder="Zopakujte nové heslo"
                  className="w-full rounded-xl border border-white/10 bg-[#0D1015] px-3 py-2 text-xs font-medium text-slate-100 placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                />
              </div>
            </div>

            {pwdStatus && (
              <div
                role="status"
                className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                  pwdStatus.ok
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                    : "border-rose-500/40 bg-rose-500/10 text-rose-200"
                }`}
              >
                {pwdStatus.message}
              </div>
            )}

            <button
              type="submit"
              className="rounded-lg bg-sky-400 hover:bg-sky-300 px-4 py-2 text-xs font-bold text-slate-950 transition-colors cursor-pointer"
            >
              Změnit heslo
            </button>
          </form>
        </div>

        {/* Sound settings */}
        <div className="space-y-3 pb-5 border-b border-white/[0.08]">
          <h4 className="text-sm font-bold text-emerald-400">Dvojité cinknutí při nové zakázce</h4>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={soundEnabled}
                onChange={(e) => onToggleSound(e.target.checked)}
                className="rounded border-slate-600 bg-[#0D1015] text-emerald-400 focus:ring-0"
              />
              <span>Přehrávat dvojité cinknutí při nové zakázce</span>
            </label>

            <button
              type="button"
              onClick={onTestChime}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#171B23] hover:bg-[#1E2430] px-3.5 py-1.5 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Test cinknutí</span>
            </button>
          </div>
        </div>

        {/* JSON backup */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h4 className="text-sm font-bold text-slate-100">Záloha a přenos dat (JSON)</h4>
            <p className="text-xs text-slate-400 mt-0.5">
              Export nebo import zakázek, místností, členů a profilových fotek
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onExportJson}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#171B23] hover:bg-[#1E2430] px-3.5 py-2 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>

            <label className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-400/10 hover:bg-sky-400/20 px-3.5 py-2 text-xs font-semibold text-sky-300 transition-colors cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Import JSON</span>
              <input
                type="file"
                accept="application/json,.json"
                onChange={handleImportChange}
                className="hidden"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
};
