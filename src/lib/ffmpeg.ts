const CDN = 'https://cdn.jsdelivr.net/npm'
const FFMPEG_VERSION = '0.12.15'
const UTIL_VERSION = '0.12.2'
const CORE_VERSION = '0.12.10'

let loaded: { ffmpeg: { load: (o: unknown) => Promise<void>; writeFile: (p: string, d: unknown) => Promise<void>; exec: (a: string[]) => Promise<number>; readFile: (p: string) => Promise<unknown>; on: (e: string, cb: (p: { progress: number }) => void) => void; terminate?: () => void } } | null =
  null

/**
 * WebM(또는 MP4) 결과물을 MP4(H.264/AAC)로 변환한다.
 * ffmpeg.wasm은 30MB 안팎이라 필요할 때만 CDN에서 불러온다. (인터넷 필요)
 */
export async function convertToMp4(input: Blob, onProgress?: (ratio: number) => void): Promise<Blob> {
  if (!loaded) {
    const [{ FFmpeg }, { toBlobURL }] = await Promise.all([
      import(/* @vite-ignore */ `${CDN}/@ffmpeg/ffmpeg@${FFMPEG_VERSION}/+esm`),
      import(/* @vite-ignore */ `${CDN}/@ffmpeg/util@${UTIL_VERSION}/+esm`),
    ])
    const ffmpeg = new FFmpeg()
    ffmpeg.on('progress', ({ progress }: { progress: number }) => {
      onProgress?.(Math.min(0.99, Math.max(0, progress)))
    })
    await ffmpeg.load({
      classWorkerURL: await toBlobURL(
        `${CDN}/@ffmpeg/ffmpeg@${FFMPEG_VERSION}/dist/esm/worker.js`,
        'text/javascript',
      ),
      coreURL: await toBlobURL(`${CDN}/@ffmpeg/core@${CORE_VERSION}/dist/esm/ffmpeg-core.js`, 'text/javascript'),
      wasmURL: await toBlobURL(
        `${CDN}/@ffmpeg/core@${CORE_VERSION}/dist/esm/ffmpeg-core.wasm`,
        'application/wasm',
      ),
    })
    loaded = { ffmpeg }
  }

  const { ffmpeg } = loaded
  const inputExt = input.type.includes('mp4') ? 'mp4' : 'webm'
  const inputName = `input.${inputExt}`
  const bytes = new Uint8Array(await input.arrayBuffer())
  await ffmpeg.writeFile(inputName, bytes)

  const args =
    inputExt === 'mp4'
      ? ['-i', inputName, '-c', 'copy', '-movflags', '+faststart', 'output.mp4']
      : [
          '-i',
          inputName,
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-crf',
          '23',
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          '-b:a',
          '128k',
          '-movflags',
          '+faststart',
          'output.mp4',
        ]

  await ffmpeg.exec(args)
  const data = (await ffmpeg.readFile('output.mp4')) as Uint8Array
  onProgress?.(1)
  return new Blob([data], { type: 'video/mp4' })
}
