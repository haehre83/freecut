import { useProjectStore } from '@/features/media-library/deps/projects'
import { useTimelineStore } from '@/features/media-library/deps/timeline-stores'
import { DEFAULT_PROJECT_HEIGHT, DEFAULT_PROJECT_WIDTH } from '@/shared/projects/defaults'
import { usePlaybackStore } from '@/shared/state/playback'
import { useSelectionStore } from '@/shared/state/selection'
import {
  inferSubtitleFormat,
  parseSrt,
  parseVtt,
  type SubtitleFormat,
} from '@/shared/utils/subtitles'
import type { TimelineTrack } from '@/types/timeline'
import {
  buildCaptionTrackAbove,
  buildStandaloneSubtitleSegment,
  findCompatibleCaptionTrack,
} from '../utils/caption-items'

interface SubtitleImportResult {
  insertedItemCount: number
  cueCount: number
  warnings: string[]
  fileName: string
  format: SubtitleFormat
}

function readTextFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error ?? new Error(`Could not read ${file.name}`))
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.readAsText(file)
  })
}

class SubtitleImportService {
  async importFile(file: File): Promise<SubtitleImportResult> {
    const format = inferSubtitleFormat(file.name)
    if (!format) {
      throw new Error('Unsupported subtitle format. Choose an SRT or VTT file.')
    }

    const text = await readTextFile(file)
    const parsed = format === 'srt' ? parseSrt(text) : parseVtt(text)
    const emptyResult = {
      insertedItemCount: 0,
      cueCount: parsed.cues.length,
      warnings: parsed.warnings,
      fileName: file.name,
      format,
    }
    if (parsed.cues.length === 0) return emptyResult

    const timeline = useTimelineStore.getState()
    const project = useProjectStore.getState().currentProject
    const canvasWidth = project?.metadata.width ?? DEFAULT_PROJECT_WIDTH
    const canvasHeight = project?.metadata.height ?? DEFAULT_PROJECT_HEIGHT
    const startFrame = usePlaybackStore.getState().currentFrame
    const source = {
      type: 'subtitle-import' as const,
      fileName: file.name,
      format,
      importedAt: Date.now(),
    }
    const draft = buildStandaloneSubtitleSegment({
      trackId: '',
      cues: parsed.cues,
      timelineFps: timeline.fps,
      canvasWidth,
      canvasHeight,
      startFrame,
      source,
    })
    if (!draft) return emptyResult

    let nextTracks: TimelineTrack[] | null = null
    let targetTrack = findCompatibleCaptionTrack(
      timeline.tracks,
      timeline.items,
      draft.from,
      draft.from + draft.durationInFrames,
    )
    if (!targetTrack) {
      const topmostOrder = timeline.tracks.reduce(
        (lowest, track) => Math.min(lowest, track.order),
        0,
      )
      targetTrack = buildCaptionTrackAbove(timeline.tracks, topmostOrder)
      nextTracks = [...timeline.tracks, targetTrack].sort((a, b) => a.order - b.order)
    }

    const segment = { ...draft, trackId: targetTrack.id }
    const currentTimeline = useTimelineStore.getState()
    if (nextTracks) {
      currentTimeline.addItemOnNewTrack(segment, nextTracks)
    } else {
      currentTimeline.addItems([segment])
    }
    useSelectionStore.getState().selectItems([segment.id])

    return { ...emptyResult, insertedItemCount: 1 }
  }
}

export const subtitleImportService = new SubtitleImportService()
