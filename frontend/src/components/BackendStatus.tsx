"use client";

import { useState } from "react";
import { publicEnv } from "@/lib/env";

type HealthState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "up"; profile: string; version: string }
  | { status: "down"; message: string };

export function BackendStatus() {
  const [state, setState] = useState<HealthState>({ status: "idle" });

  async function checkBackend() {
    setState({ status: "checking" });
    try {
      const res = await fetch(`${publicEnv.apiUrl}/api/v1/health`, {
        cache: "no-store",
      });
      if (!res.ok) {
        setState({ status: "down", message: `HTTP ${res.status}` });
        return;
      }
      const data = (await res.json()) as {
        status?: string;
        profile?: string;
        version?: string;
      };
      setState({
        status: "up",
        profile: data.profile ?? "unknown",
        version: data.version ?? "0.1.0",
      });
    } catch {
      setState({
        status: "down",
        message: "Server unreachable — wait ~30–60s if the free backend is waking up.",
      });
    }
  }

  return (
    <div className="rounded-xl border border-emerald-800/60 bg-emerald-950/60 p-4 text-sm text-emerald-100">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium text-emerald-200">Backend API Connection</p>
          <p className="font-mono text-xs text-emerald-300/80">
            {publicEnv.apiUrl}/api/v1/health
          </p>
        </div>
        <button
          type="button"
          onClick={checkBackend}
          disabled={state.status === "checking"}
          className="cursor-pointer rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-emerald-950 transition hover:bg-emerald-400 disabled:opacity-60"
        >
          {state.status === "checking" ? "Checking..." : "Check Health"}
        </button>
      </div>

      {state.status === "up" && (
        <p className="mt-3 text-xs text-emerald-300">
          Status: <span className="font-semibold text-emerald-200">UP</span>{" "}
          (v{state.version}, profile: {state.profile})
        </p>
      )}
      {state.status === "down" && (
        <p className="mt-3 text-xs text-amber-300">
          Status: <span className="font-semibold">OFFLINE</span> —{" "}
          {state.message}
        </p>
      )}
    </div>
  );
}
