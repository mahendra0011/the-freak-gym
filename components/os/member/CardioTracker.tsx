"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Activity, Loader2, MapPin, Square } from "lucide-react";
import { logCardioAction } from "@/app/actions/cardio";
import {
  CARDIO_ACTIVITIES,
  CARDIO_LABELS,
  cardioCalories,
  formatDuration,
  formatPace,
  haversineKm,
  isValidGeoPoint,
  routeDistanceKm,
  type CardioActivity,
  type GeoPoint,
} from "@/lib/os/cardioMath";
import { cn } from "@/lib/utils";

const BTN =
  "inline-flex items-center gap-1.5 rounded-lg border border-os-line bg-os-raised px-2.5 py-1.5 text-[11px] font-semibold text-os-secondary transition hover:text-os-text disabled:cursor-not-allowed disabled:opacity-50";
const BTN_PRIMARY =
  "inline-flex items-center gap-1.5 rounded-lg bg-os-accent px-3 py-1.5 text-[11px] font-semibold text-[#031018] transition hover:bg-os-accent-strong disabled:cursor-not-allowed disabled:opacity-50";
const INPUT =
  "h-9 w-full rounded-xl border border-os-line bg-os-inset px-2.5 text-[12px] text-os-text outline-none focus:border-os-accent/50";
const LABEL = "mb-1 block text-[10.5px] font-medium text-os-secondary";

/** GPS accuracy above this (metres) is ignored as noisy. */
const GPS_MAX_ACCURACY_M = 45;
/** Ignore tiny GPS jitter moves below ~3 m. */
const GPS_MIN_MOVE_KM = 0.003;

/**
 * Cardio logging: GPS route tracking (run / cycle / walk) plus manual entry.
 * Distance/pace/calorie math lives in lib/os/cardioMath.ts so server re-checks it.
 */
export default function CardioTracker({ weightKg }: { weightKg: number }) {
  const router = useRouter();
  const [activity, setActivity] = useState<CardioActivity>("run");
  const [distance, setDistance] = useState("");
  const [minutes, setMinutes] = useState("");
  const [sessionDate, setSessionDate] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const [tracking, setTracking] = useState(false);
  const [points, setPoints] = useState<GeoPoint[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [savingGps, startGpsSave] = useTransition();
  const watchIdRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const pointsRef = useRef<GeoPoint[]>([]);
  const lastRef = useRef<GeoPoint | null>(null);

  useEffect(() => {
    if (!tracking) return;
    const id = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAtRef.current) / 1000));
    }, 1000);
    return () => clearInterval(id);
  }, [tracking]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current != null && typeof navigator !== "undefined" && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const label = CARDIO_LABELS[activity].toLowerCase();
  const liveDistance = tracking ? routeDistanceKm(points) : 0;

  const manualDistance = Number(distance);
  const manualCalories =
    Number.isFinite(manualDistance) && manualDistance > 0
      ? cardioCalories(activity, weightKg, manualDistance)
      : 0;

  const saveManual = () => {
    setMessage(null);
    setError(null);
    const d = Number(distance);
    const mins = Number(minutes);
    if (!Number.isFinite(d) || d <= 0) return setError("Enter a distance above 0 km");
    if (!Number.isFinite(mins) || mins <= 0) return setError("Enter the duration in minutes");
    const durationSec = Math.round(mins * 60);
    if (durationSec < 10) return setError("Duration must be at least 10 seconds");
    startTransition(async () => {
      const res = await logCardioAction({
        activity,
        distanceKm: d,
        durationSec,
        date: sessionDate || undefined,
      });
      if (res.ok) {
        setMessage(
          `Saved ${label}: ${res.distanceKm} km in ${formatDuration(res.durationSec ?? durationSec)} (~${res.calories ?? 0} kcal).`
        );
        setDistance("");
        setMinutes("");
        setSessionDate("");
        router.refresh();
      } else {
        setError(res.error ?? "Cardio session could not be saved. Try again.");
      }
    });
  };

  const startTracking = () => {
    setMessage(null);
    setError(null);
    setGpsError(null);
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setError("GPS is not available on this device. Use manual log instead.");
      return;
    }
    pointsRef.current = [];
    lastRef.current = null;
    setPoints([]);
    setElapsed(0);
    startedAtRef.current = Date.now();
    setTracking(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const p: GeoPoint = { lat: pos.coords.latitude, lng: pos.coords.longitude, t: pos.timestamp };
        if (!isValidGeoPoint(p)) return;
        const accuracy = Number(pos.coords.accuracy);
        const first = lastRef.current == null;
        if (!first && Number.isFinite(accuracy) && accuracy > GPS_MAX_ACCURACY_M) return;
        if (lastRef.current && haversineKm(lastRef.current, p) < GPS_MIN_MOVE_KM) return;
        lastRef.current = p;
        pointsRef.current = [...pointsRef.current, p];
        setPoints(pointsRef.current);
      },
      (err) => {
        setGpsError(
          err.code === 1
            ? "Location permission denied. Allow location access in your browser or use manual log."
            : "GPS signal is weak right now. Move to an open area or use manual log."
        );
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 }
    );
  };

  const stopTracking = () => {
    if (watchIdRef.current != null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setTracking(false);
    const durationSec = Math.max(1, Math.floor((Date.now() - startedAtRef.current) / 1000));
    setElapsed(durationSec);
    const route = pointsRef.current;
    if (route.length < 2) {
      setGpsError("Route is too short to save. Log this session manually instead.");
      pointsRef.current = [];
      lastRef.current = null;
      setPoints([]);
      return;
    }
    if (durationSec < 10) {
      setGpsError("Track for at least 10 seconds before saving.");
      return;
    }
    startGpsSave(async () => {
      const res = await logCardioAction({ activity, durationSec, route });
      if (res.ok) {
        setMessage(
          `GPS ${label} saved: ${res.distanceKm} km in ${formatDuration(res.durationSec ?? durationSec)} (~${res.calories ?? 0} kcal).`
        );
        setGpsError(null);
        pointsRef.current = [];
        lastRef.current = null;
        setPoints([]);
        setElapsed(0);
        router.refresh();
      } else {
        setGpsError(res.error ?? "GPS session could not be saved.");
      }
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {CARDIO_ACTIVITIES.map((a) => (
          <button
            key={a}
            type="button"
            disabled={tracking}
            onClick={() => setActivity(a)}
            aria-pressed={activity === a}
            className={activity === a ? BTN_PRIMARY : BTN}
          >
            <Activity className="h-3.5 w-3.5" />
            {CARDIO_LABELS[a]}
          </button>
        ))}
        <span className="ml-auto self-center text-[10.5px] text-os-muted">
          Calories estimated for {Math.round(weightKg)} kg body weight
        </span>
      </div>

      {/* GPS tracker */}
      <div className="rounded-2xl border border-os-line bg-os-raised/50 p-3.5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="flex items-center gap-1.5 text-[12px] font-semibold text-os-text">
              <MapPin className="h-3.5 w-3.5 text-os-accent" /> GPS tracker
            </p>
            <p className="mt-0.5 text-[10.5px] text-os-muted">
              Uses your phone&apos;s location to measure the route. Keep this page open while you move. No map is
              shown.
            </p>
          </div>
        </div>

        {tracking ? (
          <div className="mt-3 space-y-2.5">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-os-line bg-os-surface/70 py-2">
                <p className="font-mono text-[16px] font-semibold tabular-nums text-os-text">
                  {formatDuration(elapsed)}
                </p>
                <p className="text-[9px] tracking-wider text-os-muted uppercase">Time</p>
              </div>
              <div className="rounded-xl border border-os-line bg-os-surface/70 py-2">
                <p className="font-mono text-[16px] font-semibold tabular-nums text-os-text">
                  {liveDistance.toFixed(2)}
                </p>
                <p className="text-[9px] tracking-wider text-os-muted uppercase">Distance (km)</p>
              </div>
              <div className="rounded-xl border border-os-line bg-os-surface/70 py-2">
                <p className="font-mono text-[16px] font-semibold tabular-nums text-os-text">
                  {formatPace(activity, liveDistance, elapsed)}
                </p>
                <p className="text-[9px] tracking-wider text-os-muted uppercase">
                  {activity === "cycle" ? "Speed" : "Pace"}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={stopTracking}
                disabled={savingGps}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-500 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-red-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {savingGps ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Square className="h-3.5 w-3.5" />}
                {savingGps ? "Saving..." : "Stop & save"}
              </button>
              <span className="text-[10.5px] text-os-muted">
                {points.length} GPS point{points.length === 1 ? "" : "s"} recorded
              </span>
            </div>
          </div>
        ) : (
          <div className="mt-3">
            <button type="button" onClick={startTracking} disabled={savingGps} className={BTN_PRIMARY}>
              {savingGps ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MapPin className="h-3.5 w-3.5" />}
              Start GPS {label}
            </button>
          </div>
        )}

        {gpsError && <p className="mt-2 text-[11px] leading-relaxed text-os-danger">{gpsError}</p>}
      </div>

      {/* Manual log */}
      <div className="rounded-2xl border border-os-line bg-os-raised/50 p-3.5">
        <p className="text-[12px] font-semibold text-os-text">Manual log</p>
        <p className="mt-0.5 text-[10.5px] text-os-muted">
          Treadmill, stationary bike or outdoor session without GPS.
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-4">
          <label className="block">
            <span className={LABEL}>Distance (km)</span>
            <input
              value={distance}
              onChange={(e) => setDistance(e.target.value)}
              inputMode="decimal"
              placeholder="e.g. 3.5"
              className={INPUT}
            />
          </label>
          <label className="block">
            <span className={LABEL}>Duration (minutes)</span>
            <input
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
              inputMode="decimal"
              placeholder="e.g. 25"
              className={INPUT}
            />
          </label>
          <label className="block">
            <span className={LABEL}>Date (optional)</span>
            <input
              type="date"
              value={sessionDate}
              onChange={(e) => setSessionDate(e.target.value)}
              className={INPUT}
            />
          </label>
          <div className="flex items-end">
            <button type="button" onClick={saveManual} disabled={pending || tracking} className={cn(BTN_PRIMARY, "w-full justify-center")}>
              {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Activity className="h-3.5 w-3.5" />}
              Log {label}
            </button>
          </div>
        </div>
        <p className="mt-2 text-[10.5px] text-os-muted">
          {manualCalories > 0
            ? `Estimated burn: ~${manualCalories} kcal for ${manualDistance} km.`
            : "Leave the date empty to log today's session."}
        </p>
      </div>

      {error && <p className="text-[11.5px] text-os-danger">{error}</p>}
      {message && (
        <p className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-[11.5px] text-emerald-200">
          {message}
        </p>
      )}
    </div>
  );
}
