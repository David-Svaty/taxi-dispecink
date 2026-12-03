import React from "react";
import type { DriverStatus, Member } from "../types/dispatch";
import { getInitials } from "../utils/dispatchLogic";

interface AvatarProps {
  member: Pick<Member, "id" | "name"> | null | undefined;
  photoUrl?: string;
  size?: "xs" | "sm" | "md" | "lg";
  onlineStatus?: DriverStatus | null;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps["size"]>, string> = {
  xs: "w-7 h-7 text-[10px] rounded-lg",
  sm: "w-9 h-9 text-[11px] rounded-xl",
  md: "w-11 h-11 text-xs rounded-xl",
  lg: "w-16 h-16 text-base rounded-2xl",
};

const STATUS_DOT: Record<DriverStatus, string> = {
  free: "bg-emerald-400",
  busy: "bg-amber-400",
  break: "bg-rose-500",
};

export const Avatar: React.FC<AvatarProps> = ({
  member,
  photoUrl,
  size = "md",
  onlineStatus = null,
}) => {
  const label = member?.name || "Uživatel";
  const sizeCls = SIZE_CLASSES[size];

  return (
    <div className="relative inline-flex shrink-0">
      {photoUrl ? (
        <img
          src={photoUrl}
          alt={label}
          referrerPolicy="no-referrer"
          className={`${sizeCls} object-cover border border-white/10 bg-[#171B23]`}
        />
      ) : (
        <div
          className={`${sizeCls} bg-gradient-to-br from-amber-400/20 via-amber-500/10 to-slate-800/80 border border-white/10 flex items-center justify-center font-bold text-amber-300 select-none`}
        >
          {getInitials(label)}
        </div>
      )}
      {onlineStatus && (
        <span
          aria-hidden="true"
          className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-[#11141A] ${STATUS_DOT[onlineStatus]}`}
        />
      )}
    </div>
  );
};
