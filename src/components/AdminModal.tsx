import React, { useEffect, useState } from "react";
import { X, UserPlus, RotateCcw, Trash2, Plus } from "lucide-react";
import type { Member, PhotoMap, Room } from "../types/dispatch";
import { ADMIN_NAME } from "../utils/dispatchLogic";
import { Avatar } from "./Avatar";

interface AdminModalProps {
  open: boolean;
  members: Member[];
  rooms: Room[];
  photoMap: PhotoMap;
  onClose: () => void;
  onAddMember: (name: string, customPassword: string, autoLogin: boolean) => Promise<string | null>;
  onResetPassword: (name: string) => Promise<void>;
  onRemoveMember: (memberId: string) => Promise<void>;
  onCreateRoom: (roomName: string) => Promise<void>;
  onRenameRoom: (roomId: string, newName: string) => Promise<void>;
  onActivateRoom: (roomId: string) => Promise<void>;
  onDeleteRoom: (roomId: string) => Promise<void>;
}

export const AdminModal: React.FC<AdminModalProps> = ({
  open,
  members,
  rooms,
  photoMap,
  onClose,
  onAddMember,
  onResetPassword,
  onRemoveMember,
  onCreateRoom,
  onRenameRoom,
  onActivateRoom,
  onDeleteRoom,
}) => {
  const [newMemberName, setNewMemberName] = useState("");
  const [newMemberPassword, setNewMemberPassword] = useState("");
  const [autoLogin, setAutoLogin] = useState(true);
  const [memberError, setMemberError] = useState<string | null>(null);
  const [newRoomName, setNewRoomName] = useState("");
  const [roomDrafts, setRoomDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    const drafts: Record<string, string> = {};
    rooms.forEach((r) => {
      drafts[r.id] = r.name;
    });
    setRoomDrafts(drafts);
    setMemberError(null);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, rooms, onClose]);

  if (!open) return null;

  const handleAddMemberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMemberError(null);
    const err = await onAddMember(newMemberName.trim(), newMemberPassword.trim(), autoLogin);
    if (err) {
      setMemberError(err);
    } else {
      setNewMemberName("");
      setNewMemberPassword("");
    }
  };

  const handleCreateRoom = async () => {
    if (!newRoomName.trim()) return;
    await onCreateRoom(newRoomName.trim());
    setNewRoomName("");
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="adminModalTitle"
      className="fixed inset-0 z-50 overflow-y-auto bg-black/75 backdrop-blur-sm p-4 flex items-center justify-center"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-2xl border border-amber-400/25 bg-[#11141A] p-6 shadow-2xl space-y-6 my-8">
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <p className="text-xs font-semibold text-amber-400">Hlavní správce</p>
            <h3 id="adminModalTitle" className="text-lg font-bold text-slate-100 mt-0.5">
              Správa řidičů a dispečerských místností
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zavřít správu"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Add driver */}
        <div className="space-y-3 pb-5 border-b border-white/[0.08]">
          <h4 className="text-sm font-bold text-emerald-400">Přidat nového řidiče</h4>
          <form onSubmit={handleAddMemberSubmit} className="space-y-3" noValidate>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="adminNewMemberName" className="block text-xs font-semibold text-slate-300 mb-1">
                  Jméno řidiče *
                </label>
                <input
                  id="adminNewMemberName"
                  type="text"
                  value={newMemberName}
                  onChange={(e) => {
                    setNewMemberName(e.target.value);
                    setMemberError(null);
                  }}
                  placeholder="např. Petr, Honza…"
                  className="w-full rounded-xl border border-white/10 bg-[#0D1015] px-3 py-2 text-sm font-medium text-slate-100 placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="adminNewMemberPassword" className="block text-xs font-semibold text-slate-300 mb-1">
                  Vlastní heslo (nepovinné)
                </label>
                <input
                  id="adminNewMemberPassword"
                  type="password"
                  value={newMemberPassword}
                  onChange={(e) => {
                    setNewMemberPassword(e.target.value);
                    setMemberError(null);
                  }}
                  placeholder="Prázdné = výchozí heslo"
                  className="w-full rounded-xl border border-white/10 bg-[#0D1015] px-3 py-2 text-sm font-medium text-slate-100 placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 flex-wrap">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoLogin}
                  onChange={(e) => setAutoLogin(e.target.checked)}
                  className="rounded border-slate-600 bg-[#0D1015] text-emerald-400 focus:ring-0"
                />
                <span>Ihned přihlásit v tomto zařízení</span>
              </label>

              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 px-4 py-2 text-xs font-bold text-slate-950 transition-colors cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Přidat řidiče</span>
              </button>
            </div>

            {memberError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200"
              >
                {memberError}
              </div>
            )}
          </form>
        </div>

        {/* Members list */}
        <div className="space-y-2.5 pb-5 border-b border-white/[0.08]">
          <h4 className="text-sm font-bold text-slate-100">Členové týmu</h4>
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {members.map((m) => {
              const isMainAdmin = m.name === ADMIN_NAME;
              return (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-3 flex-wrap rounded-xl border border-white/[0.07] bg-[#0D1015] px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar member={m} photoUrl={photoMap[m.id]} size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-100 truncate">
                        {m.name}
                        {isMainAdmin && (
                          <span className="text-amber-400 font-semibold"> · Hlavní správce</span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onResetPassword(m.name)}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-400/30 bg-amber-400/10 hover:bg-amber-400/20 px-2.5 py-1.5 text-[11px] font-semibold text-amber-300 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Obnovit heslo</span>
                    </button>

                    {!isMainAdmin && (
                      <button
                        type="button"
                        onClick={() => onRemoveMember(m.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1.5 text-[11px] font-semibold text-rose-300 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Odebrat</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Rooms list */}
        <div className="space-y-3">
          <h4 className="text-sm font-bold text-sky-400">Dispečerské místnosti</h4>
          <div className="flex items-center gap-2">
            <input
              id="adminCreateRoomInput"
              type="text"
              maxLength={40}
              value={newRoomName}
              onChange={(e) => setNewRoomName(e.target.value)}
              placeholder="Název nové místnosti (např. Noční směna, Víkend)…"
              className="flex-1 min-w-0 rounded-xl border border-white/10 bg-[#0D1015] px-3 py-2 text-sm font-medium text-slate-100 placeholder-slate-500 focus:border-sky-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleCreateRoom}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-400 hover:bg-sky-300 px-4 py-2 text-xs font-bold text-slate-950 transition-colors shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Vytvořit místnost</span>
            </button>
          </div>

          <div className="space-y-2 pt-1 max-h-52 overflow-y-auto pr-1">
            {rooms.map((room, index) => {
              const isDefault = index === 0;
              return (
                <div
                  key={room.id}
                  className="flex items-center justify-between gap-2 flex-wrap rounded-xl border border-white/[0.07] bg-[#0D1015] px-3 py-2"
                >
                  <input
                    type="text"
                    maxLength={40}
                    aria-label={`Název místnosti ${room.name}`}
                    value={roomDrafts[room.id] ?? room.name}
                    onChange={(e) =>
                      setRoomDrafts((prev) => ({ ...prev, [room.id]: e.target.value }))
                    }
                    className="flex-1 min-w-[160px] rounded-lg border border-white/10 bg-[#11141A] px-2.5 py-1.5 text-xs font-semibold text-slate-100 focus:border-sky-400 focus:outline-none"
                  />

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onRenameRoom(room.id, (roomDrafts[room.id] ?? room.name).trim())}
                      className="rounded-lg bg-sky-400 hover:bg-sky-300 px-2.5 py-1.5 text-[11px] font-bold text-slate-950 transition-colors cursor-pointer"
                    >
                      Přejmenovat
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onActivateRoom(room.id);
                        onClose();
                      }}
                      className="rounded-lg border border-white/10 bg-[#171B23] hover:bg-[#1E2430] px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 transition-colors cursor-pointer"
                    >
                      Přepnout
                    </button>

                    {!isDefault && (
                      <button
                        type="button"
                        onClick={() => onDeleteRoom(room.id)}
                        className="rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1.5 text-[11px] font-semibold text-rose-300 transition-colors cursor-pointer"
                      >
                        Smazat
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
