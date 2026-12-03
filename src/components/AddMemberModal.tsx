import React, { useEffect, useState } from "react";
import { X, Copy } from "lucide-react";
import type { Member, OnlineMember, PhotoMap } from "../types/dispatch";
import { normalizeDiacritics } from "../utils/dispatchLogic";
import { Avatar } from "./Avatar";

interface AddMemberModalProps {
  open: boolean;
  members: Member[];
  onlineMembers: OnlineMember[];
  photoMap: PhotoMap;
  onClose: () => void;
  onLogin: (driverName: string, password: string) => Promise<string | null>;
  onCopyInvite: (driverName: string) => Promise<boolean>;
}

export const AddMemberModal: React.FC<AddMemberModalProps> = ({
  open,
  members,
  onlineMembers,
  photoMap,
  onClose,
  onLogin,
  onCopyInvite,
}) => {
  const [driverName, setDriverName] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDriverName("");
    setPassword("");
    setErrorMsg(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const onlineSet = new Set(onlineMembers.map((m) => m.id));
  const selectedNorm = normalizeDiacritics(driverName);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!driverName.trim()) {
      setErrorMsg("Vyberte řidiče ze seznamu nebo zadejte jméno.");
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    const err = await onLogin(driverName.trim(), password);
    setSubmitting(false);
    if (err) {
      setErrorMsg(err);
    } else {
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="addMemberModalTitle"
      className="fixed inset-0 z-50 overflow-y-auto bg-black/75 backdrop-blur-sm p-4 flex items-center justify-center"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#11141A] p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] pb-3.5">
          <div>
            <h3 id="addMemberModalTitle" className="text-base font-bold text-slate-100">
              Přihlásit dalšího člena
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Vyberte řidiče ze seznamu nebo zadejte jméno a heslo
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zavřít dialog"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-semibold text-slate-400">
            Dostupní řidiči v systému
          </span>
          <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1">
            {members.map((m) => {
              const isSelected = Boolean(selectedNorm && normalizeDiacritics(m.name) === selectedNorm);
              const isOnline = onlineSet.has(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setDriverName(m.name);
                    setErrorMsg(null);
                  }}
                  className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? "border-emerald-400 bg-emerald-400/10 text-slate-50"
                      : "border-white/[0.08] bg-[#0D1015] hover:bg-[#171B23] text-slate-200"
                  }`}
                >
                  <Avatar member={m} photoUrl={photoMap[m.id]} size="xs" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">{m.name}</p>
                    <p className={`text-[10px] truncate ${isOnline ? "text-emerald-400" : "text-slate-400"}`}>
                      {isOnline ? "Online" : "Vybrat"}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 pt-2 border-t border-white/[0.08]" noValidate>
          <div>
            <label htmlFor="modalLoginUserInput" className="block text-xs font-semibold text-slate-300 mb-1">
              Jméno řidiče / člena
            </label>
            <input
              id="modalLoginUserInput"
              type="text"
              list="registeredMembersDatalistModal"
              value={driverName}
              onChange={(e) => {
                setDriverName(e.target.value);
                setErrorMsg(null);
              }}
              placeholder="Vyberte ze seznamu nebo napište jméno"
              className="w-full rounded-xl border border-white/10 bg-[#0D1015] px-3.5 py-2.5 text-sm font-semibold text-slate-100 placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
            />
            <datalist id="registeredMembersDatalistModal">
              {members.map((m) => (
                <option key={m.id} value={m.name} />
              ))}
            </datalist>
          </div>

          <div>
            <label htmlFor="modalLoginPasswordInput" className="block text-xs font-semibold text-slate-300 mb-1">
              Přístupové heslo
            </label>
            <input
              id="modalLoginPasswordInput"
              type="password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setErrorMsg(null);
              }}
              placeholder="Zadejte přístupové heslo"
              className="w-full rounded-xl border border-white/10 bg-[#0D1015] px-3.5 py-2.5 text-sm font-medium text-slate-100 placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
            />
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200"
            >
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-2 flex-wrap">
            <button
              type="button"
              onClick={() => onCopyInvite(driverName.trim())}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/30 bg-sky-400/10 hover:bg-sky-400/20 px-3 py-2 text-xs font-semibold text-sky-300 transition-colors cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Kopírovat pozvánku</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-white/10 bg-[#171B23] hover:bg-[#1E2430] px-4 py-2 text-xs font-semibold text-slate-300 transition-colors cursor-pointer"
              >
                Zrušit
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 px-4 py-2 text-xs font-bold text-slate-950 transition-colors cursor-pointer"
              >
                {submitting ? "Ověřuji…" : "Přihlásit"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
