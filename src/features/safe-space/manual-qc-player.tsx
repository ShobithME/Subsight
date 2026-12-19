"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { DocumentExtent, SubtitleParagraph, SubtitleRegion } from "@/types/subtitle";
import type { ValidationIssue, ValidationSeverity } from "@/types/validation";
import type { AspectRatioOption } from "@/constants/aspect-ratios";
import { PreviewFrame } from "@/features/safe-space/preview-frame";
import { PlayerControls, type ScrubberMarker } from "@/features/safe-space/player-controls";
import {
  activeCuesAt,
  formatSmpte,
  frameDurationMs,
  longestCueDuration,
  sortTimedCues,
  timelineDurationMs,
  type TimedCue,
} from "@/utils/playback";

export interface SeekRequest {
  timeMs: number;
  nonce: number;
  play?: boolean;
}

export interface ManualQcPlayerProps {
  ratio: AspectRatioOption;
  regions: SubtitleRegion[];
  paragraphs: SubtitleParagraph[];
  extent?: DocumentExtent;
  frameRate: number;
  titleSafeInsetPercent: number;
  actionSafeInsetPercent: number;
  issuesBySubtitleId: ReadonlyMap<string, ValidationIssue[]>;
  flaggedRegionSeverity: ReadonlyMap<string, ValidationSeverity>;
  videoUrl: string | null;
  selectedId: string | null;
  seekRequest: SeekRequest | null;
  onActiveCueChange: (cueId: string | null) => void;
  onSelectCue: (cueId: string) => void;
}

function worstMarkerSeverity(issues: ValidationIssue[] | undefined): ScrubberMarker["severity"] {
  if (issues?.some((issue) => issue.severity === "error")) return "error";
  if (issues?.some((issue) => issue.severity === "warning")) return "warning";
  return "info";
}

export function ManualQcPlayer({
  ratio,
  regions,
  paragraphs,
  extent,
  frameRate,
  titleSafeInsetPercent,
  actionSafeInsetPercent,
  issuesBySubtitleId,
  flaggedRegionSeverity,
  videoUrl,
  selectedId,
  seekRequest,
  onActiveCueChange,
  onSelectCue,
}: ManualQcPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const timecodeRef = useRef<HTMLSpanElement>(null);
  const scrubberRef = useRef<HTMLInputElement>(null);
  const timeMsRef = useRef(0);
  const playingRef = useRef(false);
  const speedRef = useRef(1);
  const activeKeyRef = useRef("");
  const selectedIdRef = useRef(selectedId);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [volume, setVolume] = useState(1);
  const [speed, setSpeed] = useState(1);
  const [showSafeAreas, setShowSafeAreas] = useState(true);
  const [durationMs, setDurationMs] = useState(() =>
    timelineDurationMs(paragraphs.map((paragraph) => ({
      id: paragraph.id,
      beginMs: paragraph.begin.milliseconds,
      endMs: paragraph.end.milliseconds,
    }))),
  );
  const [activeIds, setActiveIds] = useState<string[]>([]);

  const timedCues = useMemo<TimedCue[]>(
    () =>
      sortTimedCues(
        paragraphs.map((paragraph) => ({
          id: paragraph.id,
          beginMs: paragraph.begin.milliseconds,
          endMs: Math.max(paragraph.end.milliseconds, paragraph.begin.milliseconds + 1),
        })),
      ),
    [paragraphs],
  );
  const maxDurationMs = useMemo(() => Math.max(1, longestCueDuration(timedCues)), [timedCues]);
  const paragraphById = useMemo(() => new Map(paragraphs.map((paragraph) => [paragraph.id, paragraph])), [paragraphs]);

  const markers = useMemo<ScrubberMarker[]>(() => {
    const items: ScrubberMarker[] = [];
    for (const paragraph of paragraphs) {
      const issues = issuesBySubtitleId.get(paragraph.id);
      if (!issues || issues.length === 0) continue;
      items.push({
        id: paragraph.id,
        timeMs: paragraph.begin.milliseconds,
        severity: worstMarkerSeverity(issues),
        label: `${paragraph.id} at ${formatSmpte(paragraph.begin.milliseconds, frameRate)}`,
      });
    }
    return items;
  }, [paragraphs, issuesBySubtitleId, frameRate]);

  const flaggedCueIds = useMemo(() => markers.map((marker) => marker.id), [markers]);

  function paintClock(timeMs: number, mediaDurationMs: number) {
    timeMsRef.current = timeMs;
    if (timecodeRef.current) timecodeRef.current.textContent = formatSmpte(timeMs, frameRate);
    if (scrubberRef.current && mediaDurationMs > 0) {
      scrubberRef.current.value = String(Math.round((timeMs / mediaDurationMs) * 1000));
    }
  }

  function publishActiveCues(timeMs: number) {
    const active = activeCuesAt(timedCues, timeMs, maxDurationMs);
    const key = active.map((cue) => cue.id).join("|");
    if (key === activeKeyRef.current) return;
    activeKeyRef.current = key;
    const ids = active.map((cue) => cue.id);
    setActiveIds(ids);
    const currentSelected = selectedIdRef.current;
    const preferred =
      (currentSelected && ids.includes(currentSelected) ? currentSelected : null) ??
      ids.find((id) => issuesBySubtitleId.has(id)) ??
      ids[0] ??
      null;
    onActiveCueChange(preferred);
  }

  function seekTo(timeMs: number) {
    const video = videoRef.current;
    const limit = video && Number.isFinite(video.duration) && video.duration > 0 ? video.duration * 1000 : durationMs;
    const next = Math.min(Math.max(0, timeMs), limit);
    if (video && videoUrl) video.currentTime = next / 1000;
    paintClock(next, limit);
    publishActiveCues(next);
  }

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  useEffect(() => {
    const video = videoRef.current;
    if (!videoUrl || !video) {
      playingRef.current = false;
      setPlaying(false);
      return;
    }

    const syncPlaying = () => {
      const next = !video.paused && !video.ended;
      playingRef.current = next;
      setPlaying(next);
    };

    // A newly attached video starts paused. Drop simulated playback so the
    // Play/Pause button matches the media element.
    if (video.paused || video.ended) syncPlaying();

    video.addEventListener("play", syncPlaying);
    video.addEventListener("playing", syncPlaying);
    video.addEventListener("pause", syncPlaying);
    video.addEventListener("ended", syncPlaying);
    return () => {
      video.removeEventListener("play", syncPlaying);
      video.removeEventListener("playing", syncPlaying);
      video.removeEventListener("pause", syncPlaying);
      video.removeEventListener("ended", syncPlaying);
    };
  }, [videoUrl]);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    speedRef.current = speed;
    const video = videoRef.current;
    if (video) video.playbackRate = speed;
  }, [speed, videoUrl]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = muted;
    video.volume = volume;
  }, [muted, volume, videoUrl]);

  function startPlayback() {
    const video = videoRef.current;
    if (videoUrl && video) {
      playingRef.current = true;
      setPlaying(true);
      void video.play().catch(() => {
        playingRef.current = false;
        setPlaying(false);
      });
      return;
    }
    if (timeMsRef.current >= durationMs) seekTo(0);
    playingRef.current = true;
    setPlaying(true);
  }

  useEffect(() => {
    if (!seekRequest) return;
    seekTo(seekRequest.timeMs);
    if (seekRequest.play) startPlayback();
    // seekTo and startPlayback close over the latest duration and cue index.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seekRequest]);

  useEffect(() => {
    const subtitleDuration = timelineDurationMs(timedCues);
    if (!videoUrl) {
      setDurationMs(subtitleDuration);
      paintClock(Math.min(timeMsRef.current, subtitleDuration), subtitleDuration);
      return;
    }

    const video = videoRef.current;
    if (!video) return;
    const onMetadata = () => {
      const mediaDuration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration * 1000 : subtitleDuration;
      setDurationMs(mediaDuration);
      paintClock(video.currentTime * 1000, mediaDuration);
    };
    video.addEventListener("loadedmetadata", onMetadata);
    if (video.readyState >= 1) onMetadata();
    return () => video.removeEventListener("loadedmetadata", onMetadata);
    // paintClock reads refs and the current frame rate.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoUrl, timedCues]);

  useEffect(() => {
    let frame = 0;
    let videoFrame = 0;
    let last = performance.now();
    let stopped = false;
    const video = videoRef.current;

    const sample = (now: number) => {
      if (stopped) return;
      if (!videoUrl) {
        if (playingRef.current) {
          const elapsed = (now - last) * speedRef.current;
          const next = Math.min(durationMs, timeMsRef.current + elapsed);
          paintClock(next, durationMs);
          publishActiveCues(next);
          if (next >= durationMs) {
            playingRef.current = false;
            setPlaying(false);
          }
        }
        last = now;
        frame = requestAnimationFrame(sample);
        return;
      }

      if (video) {
        const mediaDuration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration * 1000 : durationMs;
        const next = video.currentTime * 1000;
        paintClock(next, mediaDuration);
        publishActiveCues(next);
        if (video.ended && playingRef.current) {
          playingRef.current = false;
          setPlaying(false);
        }
      }

      if (video && "requestVideoFrameCallback" in video) {
        videoFrame = video.requestVideoFrameCallback(() => sample(performance.now()));
      } else {
        frame = requestAnimationFrame(sample);
      }
    };

    frame = requestAnimationFrame(sample);
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      if (video && videoFrame && "cancelVideoFrameCallback" in video) {
        video.cancelVideoFrameCallback(videoFrame);
      }
    };
    // The sampler reads refs so it does not restart on every clock tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoUrl, durationMs, timedCues, maxDurationMs, frameRate]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if (event.code === "Space") {
        event.preventDefault();
        togglePlay();
      } else if (event.key === "n" || event.key === "N") {
        event.preventDefault();
        jumpError(1);
      } else if (event.key === "p" || event.key === "P") {
        event.preventDefault();
        jumpError(-1);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // Handlers close over the latest cue list through refs and state setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flaggedCueIds, selectedId, frameRate, durationMs, videoUrl]);

  function togglePlay() {
    const video = videoRef.current;
    if (videoUrl && video) {
      if (video.paused) {
        void video.play();
        setPlaying(true);
      } else {
        video.pause();
        setPlaying(false);
      }
      return;
    }
    if (!playing && timeMsRef.current >= durationMs) seekTo(0);
    setPlaying((current) => !current);
  }

  function jumpError(direction: -1 | 1) {
    if (flaggedCueIds.length === 0) return;
    const currentIndex = selectedId ? flaggedCueIds.indexOf(selectedId) : -1;
    const nextIndex =
      currentIndex < 0
        ? direction === 1
          ? 0
          : flaggedCueIds.length - 1
        : (currentIndex + direction + flaggedCueIds.length) % flaggedCueIds.length;
    const cueId = flaggedCueIds[nextIndex];
    if (!cueId) return;
    const paragraph = paragraphById.get(cueId);
    if (!paragraph) return;
    onSelectCue(cueId);
    seekTo(paragraph.begin.milliseconds);
  }

  const activeParagraphs = activeIds
    .map((id) => paragraphById.get(id))
    .filter((paragraph): paragraph is SubtitleParagraph => Boolean(paragraph));
  const selectedParagraph = selectedId ? paragraphById.get(selectedId) ?? null : activeParagraphs[0] ?? null;
  const selectedIssues = selectedParagraph ? (issuesBySubtitleId.get(selectedParagraph.id) ?? []) : [];

  return (
    <div className="flex w-full flex-col gap-3">
      <PreviewFrame
        ratio={ratio}
        regions={regions}
        activeParagraph={selectedParagraph}
        activeParagraphs={activeParagraphs}
        extent={extent}
        titleSafeInsetPercent={titleSafeInsetPercent}
        actionSafeInsetPercent={actionSafeInsetPercent}
        issues={selectedIssues}
        issuesBySubtitleId={issuesBySubtitleId}
        flaggedRegionSeverity={flaggedRegionSeverity}
        videoUrl={videoUrl}
        videoRef={videoRef}
        showSafeAreas={showSafeAreas}
      />
      <PlayerControls
        playing={playing}
        muted={muted}
        volume={volume}
        speed={speed}
        showSafeAreas={showSafeAreas}
        durationMs={durationMs}
        markers={markers}
        timecodeRef={timecodeRef}
        scrubberRef={scrubberRef}
        onTogglePlay={togglePlay}
        onStep={(direction) => seekTo(timeMsRef.current + direction * frameDurationMs(frameRate))}
        onSpeedChange={setSpeed}
        onToggleMute={() => setMuted((current) => !current)}
        onVolumeChange={(next) => {
          setVolume(next);
          setMuted(next === 0);
        }}
        onToggleSafeAreas={() => setShowSafeAreas((current) => !current)}
        onSeekRatio={(ratioValue) => seekTo(ratioValue * durationMs)}
        onMarkerSelect={(marker) => {
          onSelectCue(marker.id);
          seekTo(marker.timeMs);
        }}
        onPreviousError={() => jumpError(-1)}
        onNextError={() => jumpError(1)}
        errorCount={flaggedCueIds.length}
      />
    </div>
  );
}
