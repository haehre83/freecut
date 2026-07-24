import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

const state = vi.hoisted(() => ({
  timeline: {
    fps: 30,
    tracks: [] as Array<Record<string, unknown>>,
    items: [] as Array<Record<string, unknown>>,
    setTracks: vi.fn(),
    addItems: vi.fn(),
    addItemOnNewTrack: vi.fn(),
  },
  currentFrame: 0,
  selectItems: vi.fn(),
}))

vi.mock('@/features/media-library/deps/projects', () => ({
  useProjectStore: {
    getState: () => ({ currentProject: { metadata: { width: 1920, height: 1080 } } }),
  },
}))

vi.mock('@/features/media-library/deps/timeline-stores', () => ({
  useTimelineStore: { getState: () => state.timeline },
}))

vi.mock('@/shared/state/playback', () => ({
  usePlaybackStore: { getState: () => ({ currentFrame: state.currentFrame }) },
}))

vi.mock('@/shared/state/selection', () => ({
  useSelectionStore: { getState: () => ({ selectItems: state.selectItems }) },
}))

import { subtitleImportService } from './subtitle-import-service'

describe('subtitleImportService', () => {
  beforeEach(() => {
    state.timeline.fps = 30
    state.timeline.tracks = []
    state.timeline.items = []
    state.currentFrame = 0
    state.timeline.setTracks.mockReset().mockImplementation((tracks) => {
      state.timeline.tracks = tracks
    })
    state.timeline.addItems.mockReset().mockImplementation((items) => {
      state.timeline.items.push(...items)
    })
    state.timeline.addItemOnNewTrack.mockReset().mockImplementation((item, tracks) => {
      state.timeline.tracks = tracks
      state.timeline.items.push(item)
    })
    state.selectItems.mockReset()
  })

  it('imports SRT cues with source timing into a selected subtitle segment', async () => {
    state.timeline.tracks = [
      {
        id: 'video-track',
        name: 'V1',
        kind: 'video',
        height: 100,
        locked: false,
        syncLock: true,
        visible: true,
        muted: false,
        solo: false,
        volume: 1,
        order: 0,
        items: [],
      },
    ]
    state.timeline.items = [
      {
        id: 'video-item',
        type: 'video',
        trackId: 'video-track',
        from: 0,
        durationInFrames: 300,
      },
    ]
    const file = new File(
      [
        '1\n00:00:01,250 --> 00:00:02,500\nFirst cue\n\n',
        '2\n00:00:03,000 --> 00:00:04,125\nSecond cue\n',
      ],
      'captions.srt',
      { type: 'application/x-subrip' },
    )

    const result = await subtitleImportService.importFile(file)

    expect(result).toMatchObject({
      insertedItemCount: 1,
      cueCount: 2,
      warnings: [],
      fileName: 'captions.srt',
      format: 'srt',
    })
    expect(state.timeline.setTracks).not.toHaveBeenCalled()
    expect(state.timeline.addItems).not.toHaveBeenCalled()
    expect(state.timeline.addItemOnNewTrack).toHaveBeenCalledOnce()

    const subtitleTrack = state.timeline.tracks.find((track) => track.id !== 'video-track')
    expect(subtitleTrack?.order).toBeLessThan(0)

    const segment = state.timeline.items.find((item) => item.type === 'subtitle')
    expect(segment).toMatchObject({
      type: 'subtitle',
      trackId: subtitleTrack?.id,
      from: 0,
      durationInFrames: 124,
      source: {
        type: 'subtitle-import',
        fileName: 'captions.srt',
        format: 'srt',
      },
      cues: [
        { startSeconds: 1.25, endSeconds: 2.5, text: 'First cue' },
        { startSeconds: 3, endSeconds: 4.125, text: 'Second cue' },
      ],
    })
    expect(state.selectItems).toHaveBeenCalledWith([segment?.id])
  })

  it('imports VTT at the current playhead without changing cue-relative timing', async () => {
    state.currentFrame = 90
    const file = new File(
      ['WEBVTT\n\n00:00:00.500 --> 00:00:01.750\nTimed VTT cue\n'],
      'captions.vtt',
      { type: 'text/vtt' },
    )

    const result = await subtitleImportService.importFile(file)

    expect(result).toMatchObject({ insertedItemCount: 1, cueCount: 1, format: 'vtt' })
    expect(state.timeline.items[0]).toMatchObject({
      from: 90,
      durationInFrames: 53,
      cues: [{ startSeconds: 0.5, endSeconds: 1.75, text: 'Timed VTT cue' }],
    })
  })

  it('returns an empty result without mutating the timeline when no valid cues exist', async () => {
    const result = await subtitleImportService.importFile(
      new File(['not a subtitle'], 'empty.srt', { type: 'application/x-subrip' }),
    )

    expect(result.insertedItemCount).toBe(0)
    expect(result.cueCount).toBe(0)
    expect(state.timeline.setTracks).not.toHaveBeenCalled()
    expect(state.timeline.addItems).not.toHaveBeenCalled()
    expect(state.timeline.addItemOnNewTrack).not.toHaveBeenCalled()
    expect(state.selectItems).not.toHaveBeenCalled()
  })

  it('rejects unsupported file extensions before reading the file', async () => {
    await expect(
      subtitleImportService.importFile(new File(['text'], 'captions.txt', { type: 'text/plain' })),
    ).rejects.toThrow('Unsupported subtitle format')
  })
})
