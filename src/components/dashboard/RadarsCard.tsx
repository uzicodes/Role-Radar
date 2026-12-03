"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type FormEvent } from "react";
import {
  createRadar,
  deleteRadar,
  getRadarPreviewCount,
  sendTestRadarDigest,
  toggleRadarActive,
  updateRadar,
} from "@/app/actions/radars";

interface RadarCardItem {
  id: string;
  title: string;
  keywords: string[];
  excludeKeywords: string[];
  locations: string[];
  remoteOnly: boolean;
  isActive: boolean;
}

interface RadarDraft {
  title: string;
  keywords: string;
  excludeKeywords: string;
  locations: string;
  remoteOnly: boolean;
}

export default function RadarsCard({
  radars,
}: {
  radars: RadarCardItem[];
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [keywords, setKeywords] = useState("");
  const [excludeKeywords, setExcludeKeywords] = useState("");
  const [locations, setLocations] = useState("");
  const [remoteOnly, setRemoteOnly] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [editingRadarId, setEditingRadarId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<RadarDraft | null>(null);
  const [previewCounts, setPreviewCounts] = useState<Record<string, number | null>>({});
  const [testFeedback, setTestFeedback] = useState<string | null>(null);
  const [isTestPending, startTestTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;
    Promise.all(
      radars.map(async (radar) => {
        const result = await getRadarPreviewCount(radar);
        return [radar.id, result.success ? result.count : null] as const;
      }),
    )
      .then((counts) => {
        if (!cancelled) setPreviewCounts(Object.fromEntries(counts));
      })
      .catch(() => {
        if (!cancelled) {
          setPreviewCounts(
            Object.fromEntries(radars.map((radar) => [radar.id, null])),
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [radars]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      const result = await createRadar(
        title,
        keywords.split(","),
        locations.split(","),
        remoteOnly,
        excludeKeywords.split(","),
      );
      if (!result.success) {
        setFeedback(result.error);
        return;
      }

      setTitle("");
      setKeywords("");
      setExcludeKeywords("");
      setLocations("");
      setRemoteOnly(false);
      setFeedback("Radar created.");
      router.refresh();
    });
  }

  function beginEdit(radar: RadarCardItem) {
    setEditingRadarId(radar.id);
    setEditDraft({
      title: radar.title,
      keywords: radar.keywords.join(", "),
      excludeKeywords: radar.excludeKeywords.join(", "),
      locations: radar.locations.join(", "),
      remoteOnly: radar.remoteOnly,
    });
  }

  function handleEditSubmit(event: FormEvent<HTMLFormElement>, radarId: string) {
    event.preventDefault();
    if (!editDraft) return;

    setFeedback(null);
    startTransition(async () => {
      const result = await updateRadar(radarId, {
        title: editDraft.title,
        keywords: editDraft.keywords.split(","),
        excludeKeywords: editDraft.excludeKeywords.split(","),
        locations: editDraft.locations.split(","),
        remoteOnly: editDraft.remoteOnly,
      });
      if (!result.success) {
        setFeedback(result.error);
        return;
      }

      setEditingRadarId(null);
      setEditDraft(null);
      setFeedback("Radar updated.");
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

  function handleTestDigest() {
    setTestFeedback(null);
    startTestTransition(async () => {
      const result = await sendTestRadarDigest();
      setTestFeedback(
        result.success
          ? `Test digest sent with ${result.count} ${result.count === 1 ? "match" : "matches"}.`
          : result.error,
      );
    });
  }

  return (
    <section className="rounded-2xl border border-[#00574f]/80 bg-[#00332e]/70 p-6 text-[#A4F002] shadow-lg shadow-black/20 backdrop-blur-md">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Job radars</h2>
          <p className="mt-1 text-sm text-[#A4F002]/70">
            Create personal searches to filter each daily digest.
          </p>
        </div>
        <button
          type="button"
          onClick={handleTestDigest}
          disabled={isTestPending}
          className="rounded-lg border border-[#00574f] px-3 py-2 text-xs font-semibold hover:bg-[#00332e] disabled:opacity-60"
        >
          {isTestPending ? "Sending..." : "Send Test Digest"}
        </button>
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
            htmlFor="radar-exclude-keywords"
          >
            Exclude keywords (comma separated)
          </label>
          <input
            id="radar-exclude-keywords"
            value={excludeKeywords}
            onChange={(event) => setExcludeKeywords(event.target.value)}
            disabled={isPending}
            placeholder="Senior, Staff, Principal"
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
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold">{radar.title}</h3>
                  <span className="rounded-full border border-[#00574f] px-2 py-0.5 text-[10px] uppercase tracking-wide text-[#A4F002]/70">
                    {radar.isActive ? "Active" : "Paused"}
                  </span>
                  <span className="rounded-full border border-[#00574f] px-2 py-0.5 text-[10px] text-[#A4F002]/70">
                    {previewCounts[radar.id] === undefined
                      ? "Checking matches..."
                      : previewCounts[radar.id] === null
                        ? "Count unavailable"
                        : `${previewCounts[radar.id]} ${previewCounts[radar.id] === 1 ? "match" : "matches"} this week`}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#A4F002]/65">
                  {[
                    ...radar.keywords,
                    ...radar.excludeKeywords.map((term) => `-${term}`),
                    ...radar.locations,
                    ...(radar.remoteOnly ? ["Remote only"] : []),
                  ].join(" · ") || "No extra filters"}
                </p>
                {editingRadarId === radar.id && editDraft && (
                  <form
                    className="mt-4 grid gap-3 sm:grid-cols-2"
                    onSubmit={(event) => handleEditSubmit(event, radar.id)}
                  >
                    {([
                      ["title", "Radar title"],
                      ["keywords", "Keywords"],
                      ["excludeKeywords", "Exclude keywords"],
                      ["locations", "Locations"],
                    ] as const).map(([field, label]) => (
                      <label key={field} className="space-y-1 text-xs">
                        <span className="block font-semibold text-[#A4F002]/80">
                          {label}
                        </span>
                        <input
                          required={field === "title"}
                          value={editDraft[field]}
                          onChange={(event) =>
                            setEditDraft({
                              ...editDraft,
                              [field]: event.target.value,
                            })
                          }
                          disabled={isPending}
                          className="w-full rounded-lg border border-[#00574f] bg-[#00332e] px-3 py-2 text-sm text-[#A4F002] outline-none focus:border-[#A4F002]/70 disabled:opacity-60"
                        />
                      </label>
                    ))}
                    <label className="inline-flex items-center gap-2 text-sm text-[#A4F002]/80 sm:col-span-2">
                      <input
                        type="checkbox"
                        checked={editDraft.remoteOnly}
                        onChange={(event) =>
                          setEditDraft({
                            ...editDraft,
                            remoteOnly: event.target.checked,
                          })
                        }
                        disabled={isPending}
                        className="accent-[#A4F002]"
                      />
                      Remote-only roles
                    </label>
                    <div className="flex gap-2 sm:col-span-2">
                      <button
                        type="submit"
                        disabled={isPending}
                        className="rounded-lg bg-[#A4F002] px-3 py-2 text-xs font-bold text-[#00403A] disabled:opacity-60"
                      >
                        Save changes
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingRadarId(null);
                          setEditDraft(null);
                        }}
                        disabled={isPending}
                        className="rounded-lg border border-[#00574f] px-3 py-2 text-xs font-semibold disabled:opacity-60"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => beginEdit(radar)}
                  disabled={isPending}
                  className="rounded-lg border border-[#00574f] px-3 py-2 text-xs font-semibold hover:bg-[#00332e] disabled:opacity-60"
                >
                  Edit
                </button>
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
      {testFeedback && (
        <p aria-live="polite" className="mt-3 text-sm text-[#A4F002]">
          {testFeedback}
        </p>
      )}
    </section>
  );
}
