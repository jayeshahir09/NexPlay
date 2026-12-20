"use client";

import { useState } from "react";
import { UserCheck, X } from "lucide-react";

interface NameSetupModalProps {
  open: boolean;
  initialName: string;
  required: boolean;
  onSave: (name: string) => Promise<void>;
  onClose: () => void;
}

export function NameSetupModal({
  open,
  initialName,
  required,
  onSave,
  onClose,
}: NameSetupModalProps) {
  if (!open) return null;
  return (
    <NameSetupModalInner
      key={`${required ? "req" : "edit"}:${initialName}`}
      initialName={initialName}
      required={required}
      onSave={onSave}
      onClose={onClose}
    />
  );
}

function NameSetupModalInner({
  initialName,
  required,
  onSave,
  onClose,
}: Omit<NameSetupModalProps, "open">) {
  const [name, setName] = useState(initialName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError("Please enter at least 2 characters.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSave(trimmed);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save name.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-2xl border-2 border-amber-400/70 bg-slate-950 p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-widest text-amber-300">
              <UserCheck className="h-3.5 w-3.5" />
              {required ? "Welcome to Card Arena" : "Change Display Name"}
            </p>
            <h2 className="mt-1 text-lg font-extrabold text-white">
              {required ? "Set Your Player Name" : "Update Your Name"}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Friends in your room will see this name. You can change it anytime.
            </p>
          </div>
          {!required && (
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {error && (
          <p className="mt-3 rounded-lg border border-rose-700/70 bg-rose-950/60 px-3 py-1.5 text-xs text-rose-200">
            {error}
          </p>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <input
              type="text"
              autoFocus
              maxLength={24}
              autoComplete="nickname"
              enterKeyHint="done"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter your name (e.g. Jayesh)"
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm font-semibold text-white outline-none transition focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
            />
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
              <span>Saved automatically on this device — no login needed.</span>
              <span className="font-mono text-slate-500">{name.trim().length}/24</span>
            </div>
          </div>
          <button
            type="submit"
            disabled={saving || name.trim().length < 2}
            className="touch-manipulation w-full cursor-pointer rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 py-2.5 text-sm font-extrabold text-slate-950 shadow-lg transition active:scale-[0.99] hover:from-amber-300 hover:to-amber-400 disabled:opacity-50"
          >
            {saving ? "Saving..." : required ? "Save & Play" : "Save Name"}
          </button>
        </form>
      </div>
    </div>
  );
}
