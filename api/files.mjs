import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import { uid, hash, valid, day } from './db.mjs'
export function probe(path) {
  return JSON.parse(
    execFileSync(
      'ffprobe',
      [
        '-v',
        'error',
        '-protocol_whitelist',
        'file',
        '-format_whitelist',
        'mov,mp4,m4a,3gp,3g2,mj2,mp3,wav,png_pipe,jpeg_pipe,webp_pipe,aiff',
        '-show_streams',
        '-show_format',
        '-of',
        'json',
        path,
      ],
      { timeout: 15000, stdio: ['ignore', 'pipe', 'pipe'] },
    ),
  )
}
export function upload(u, buf, b) {
  valid(Buffer.isBuffer(buf) && buf.length, '文件为空')
  valid(
    !b.right || ['自有', '已授权', '仅分析', '仅供参考'].includes(b.right),
    '用途无效',
  )
  valid(
    !b.platform || ['全部', '抖音', '小红书'].includes(b.platform),
    '平台无效',
  )
  valid(!b.until || /^\d{4}-\d{2}-\d{2}$/.test(b.until), '授权日期无效')
  let id = uid(),
    dir = '.local/files/' + u.team + '/',
    tmp = dir + id
  fs.writeFileSync(tmp, buf)
  try {
    let info = probe(tmp),
      s = info.streams.find((s) => s.codec_type === 'video') || info.streams[0]
    let ext = {
      h264: 'mp4',
      hevc: 'mp4',
      png: 'png',
      mjpeg: 'jpg',
      webp: 'webp',
      aac: 'm4a',
      mp3: 'mp3',
      pcm_s16le: 'wav',
    }[s.codec_name]
    valid(
      ext && (!s.width || s.width * s.height <= 40000000),
      '请使用 MP4、PNG、JPG、WebP、MP3、WAV 或 M4A',
    )
    let type = ['png', 'jpg', 'webp'].includes(ext)
      ? 'image'
      : ext === 'mp4'
        ? 'video'
        : 'audio'
    let file = id + '.' + ext
    fs.renameSync(tmp, dir + file)
    return {
      id,
      file,
      sha: hash(buf),
      name: String(b.name || file).slice(0, 130),
      type,
      seconds: +info.format.duration || 0,
      right: b.right || '自有',
      platform: b.platform || '全部',
      sku: b.sku || null,
      until: b.until || '2028-12-31',
      by: u.name,
    }
  } catch (e) {
    if (e.status === 422) throw e
    valid(false, '无法读取媒体，请检查格式或文件完整性')
  } finally {
    fs.rmSync(tmp, { force: true })
  }
}
