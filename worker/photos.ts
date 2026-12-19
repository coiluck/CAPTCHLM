import sharp from 'sharp'
import { fileURLToPath } from 'node:url'

// JPEG のデコードと縮小はビルド時に済ませる。
export const photos = await Promise.all([
  'avatar.jpg',
  'riverbank.jpg',
  'night-street.jpg',
  'guardrail.jpg',
  'statue.jpg',
  'shop-display.jpg',
  'shrine.jpg',
  'railway-bridge.jpg',
].map(async name => {
  const path = fileURLToPath(new URL('./photos/' + name, import.meta.url))
  const rgb = await sharp(path).resize(112, 112, { fit: 'cover' }).removeAlpha().raw().toBuffer()
  return rgb.toString('base64')
}))
