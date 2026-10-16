/** Background art for a room (see public/rooms/README.md). */
export function roomImage(roomId) {
  return `/rooms/${roomId}.webp`
}

const preloaded = new Set()

/** Warm the browser cache for rooms the user might walk to next. */
export function preloadRoomImages(roomIds) {
  roomIds.forEach((id) => {
    if (preloaded.has(id)) return
    preloaded.add(id)
    const img = new Image()
    img.src = roomImage(id)
  })
}

/** Resolve once the room image is decoded (or after timeoutMs, whichever is first). */
export function decodeRoomImage(roomId, timeoutMs = 1500) {
  const img = new Image()
  img.src = roomImage(roomId)
  const decoded = img.decode ? img.decode().catch(() => {}) : Promise.resolve()
  return Promise.race([decoded, new Promise((resolve) => setTimeout(resolve, timeoutMs))])
}
