export const SUBTITLE_FILE_PICKER_TYPES = [
  {
    description: 'Subtitle files',
    accept: {
      'application/x-subrip': ['.srt'],
      'text/vtt': ['.vtt'],
    },
  },
] satisfies FilePickerAcceptType[]

export async function showSubtitleFilePicker(): Promise<File | null> {
  const handles = await window.showOpenFilePicker({
    multiple: false,
    types: SUBTITLE_FILE_PICKER_TYPES,
  })
  const handle = handles[0]
  return handle ? handle.getFile() : null
}
