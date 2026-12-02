"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import {
  createRadar,
  deleteRadar,
  toggleRadarActive,
} from "@/app/actions/radars";

interface RadarCardItem {
  id: string;
  title: string;
  keywords: string[];
  locations: string[];
  remoteOnly: boolean;
  isActive: boolean;
}

export default function RadarsCard({
  radars,
}: {
  radars: RadarCardItem[];
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [keywords, setKeywords] = useState("");
  const [locations, setLocations] = useState("");
  const [remoteOnly, setRemoteOnly] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      const result = await createRadar(
        title,
        keywords.split(","),
        locations.split(","),
        remoteOnly,
      );
      if (!result.success) {
        setFeedback(result.error);
        return;
      }

      setTitle("");
      setKeywords("");
      setLocations("");
      setRemoteOnly(false);
      setFeedback("Radar created.");
      router.refresh();
    });
  }

  function handleToggle(radarId: string) {
    setFeedback(null);
    startTransition(async () => {
      const result = await toggleRadarActive(radarId);
      if (!result.success) {
        setFeedback(result.error);
        return;
      }
      router.refresh();
    });
  }

  function handleDelete(radarId: string) {
    if (!window.confirm("Delete this radar?")) return;

    setFeedback(null);
    startTransition(async () => {
      const result = await deleteRadar(radarId);
      if (!result.success) {
        setFeedback(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <section className="rounded-2xl border border-[#00574f]/80 bg-[#00332e]/70 p-6 text-[#A4F002] shadow-lg shadow-black/20 backdrop-blur-md">
      <div className="mb-5">
        <h2 className="text-lg font-bold">Job radars</h2>
        <p className="mt-1 text-sm text-[#A4F002]/70">
          Create personal searches to filter each daily digest.
        </p>
      </div>

      <form className="grid gap-4 sm:grid-cols-2" onSubmit={handleSubmit}>
        <div className="space-y-1.5 sm:col-span-2">
          <label
            className="block text-xs font-semibold uppercase tracking-wide text-[#A4F002]/80"
            htmlFor="radar-title"
          >
            Radar title
          </label>
          <input
            id="radar-title"
            required
            maxLength={120}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            disabled={isPending}
            placeholder="Full-Stack Next.js Engineer"
            className="w-full rounded-lg border border-[#00574f] bg-[#002824] px-3 py-2.5 text-sm text-[#A4F002] outline-none placeholder:text-[#A4F002]/35 focus:border-[#A4F002]/70 disabled:opacity-60"
          />
        </div>

        <div className="space-y-1.5">
          <label
            className="block text-xs font-semibold uppercase tracking-wide text-[#A4F002]/80"
            htmlFor="radar-keywords"
          >
            Keywords (comma separated)
          </label>
          <input
            id="radar-keywords"
            value={keywords}
            onChange={(event) => setKeywords(event.target.value)}
            disabled={isPending}
            placeholder="React, TypeScript, PostgreSQL"
            className="w-full rounded-lg border border-[#00574f] bg-[#002824] px-3 py-2.5 text-sm text-[#A4F002] outline-none placeholder:text-[#A4F002]/35 focus:border-[#A4F002]/70 disabled:opacity-60"
          />
        </div>

        <div className="space-y-1.5">
          <label
            className="block text-xs font-semibold uppercase tracking-wide text-[#A4F002]/80"
            htmlFor="radar-locations"
          >
            Locations (comma separated)
          </label>
          <input
            id="radar-locations"
            value={locations}
            onChange={(event) => setLocations(event.target.value)}
            disabled={isPending}
            placeholder="Remote, Dhaka"
            className="w-full rounded-lg border border-[#00574f] bg-[#002824] px-3 py-2.5 text-sm text-[#A4F002] outline-none placeholder:text-[#A4F002]/35 focus:border-[#A4F002]/70 disabled:opacity-60"
          />
        </div>

        <label className="inline-flex items-center gap-2 text-sm text-[#A4F002]/80 sm:col-span-2">
          <input
            type="checkbox"
            checked={remoteOnly}
            onChange={(event) => setRemoteOnly(event.target.checked)}
            disabled={isPending}
            className="accent-[#A4F002]"
          />
          Remote-only roles
        </label>

        <button
          type="submit"
          disabled={isPending}
          className="justify-self-start rounded-lg bg-[#A4F002] px-4 py-2.5 text-sm font-bold text-[#00403A] transition-colors hover:bg-[#b7ff1f] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isPending ? "Please wait..." : "Create radar"}
        </button>
      </form>

      {radars.length > 0 ? (
        <ul className="mt-6 space-y-3">
          {radars.map((radar) => (
            <li
              key={radar.id}
              className="flex flex-col gap-3 rounded-xl border border-[#00574f] bg-[#002824] p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold">{radar.title}</h3>
                  <span className="rounded-full border border-[#00574f] px-2 py-0.5 text-[10px] uppercase tracking-wide text-[#A4F002]/70">
                    {radar.isActive ? "Active" : "Paused"}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#A4F002]/65">
                  {[
                    ...radar.keywords,
                    ...radar.locations,
                    ...(radar.remoteOnly ? ["Remote only"] : []),
                  ].join(" · ") || "No extra filters"}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => handleToggle(radar.id)}
                  disabled={isPending}
                  className="rounded-lg border border-[#00574f] px-3 py-2 text-xs font-semibold hover:bg-[#00332e] disabled:opacity-60"
                >
                  {radar.isActive ? "Pause" : "Activate"}
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(radar.id)}
                  disabled={isPending}
                  className="rounded-lg border border-red-400/40 px-3 py-2 text-xs font-semibold text-red-200 hover:bg-red-400/10 disabled:opacity-60"
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-6 rounded-xl border border-dashed border-[#00574f] p-4 text-sm text-[#A4F002]/60">
          You have no radars yet. Create one to receive a personalized digest.
        </p>
      )}

      {feedback && (
        <p aria-live="polite" className="mt-4 text-sm text-[#A4F002]">
          {feedback}
        </p>
      )}
    </section>
  );
}
