import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import { showSubtitleFilePicker, SUBTITLE_FILE_PICKER_TYPES } from './subtitle-file-picker'

describe('showSubtitleFilePicker', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('opens a single-file picker restricted to SRT and VTT files', async () => {
    const file = new File(['WEBVTT\n'], 'captions.vtt', { type: 'text/vtt' })
    const getFile = vi.fn().mockResolvedValue(file)
    const picker = vi.fn().mockResolvedValue([{ getFile }])
    vi.stubGlobal('showOpenFilePicker', picker)

    await expect(showSubtitleFilePicker()).resolves.toBe(file)
    expect(picker).toHaveBeenCalledWith({
      multiple: false,
      types: SUBTITLE_FILE_PICKER_TYPES,
    })
    expect(SUBTITLE_FILE_PICKER_TYPES).toEqual([
      {
        description: 'Subtitle files',
        accept: {
          'application/x-subrip': ['.srt'],
          'text/vtt': ['.vtt'],
        },
      },
    ])
    expect(getFile).toHaveBeenCalledOnce()
  })

  it('returns null when the picker yields no file handle', async () => {
    vi.stubGlobal('showOpenFilePicker', vi.fn().mockResolvedValue([]))

    await expect(showSubtitleFilePicker()).resolves.toBeNull()
  })

  it('preserves picker cancellation for the caller to handle', async () => {
    const cancellation = new DOMException('Cancelled', 'AbortError')
    vi.stubGlobal('showOpenFilePicker', vi.fn().mockRejectedValue(cancellation))

    await expect(showSubtitleFilePicker()).rejects.toBe(cancellation)
  })
})
