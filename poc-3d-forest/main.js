import * as THREE from 'https://esm.sh/three@0.160.0'
import { PointerLockControls } from 'https://esm.sh/three@0.160.0/examples/jsm/controls/PointerLockControls.js'

// --- Config ---
const ROOM_ENTER_DISTANCE = 4
const ROOM_LABEL_DISTANCE = 8
const MOVE_SPEED = 0.12
const TURN_SPEED = 0.025
const TREES_COUNT = 80
const GROUND_SIZE = 60

// Rooms use same ids as main app so room background images (rooms/{id}.png) can be shared
const ROOMS = [
  { id: 'clearing_1', name: 'Mossy Clearing', x: 0, z: 0 },
  { id: 'clearing_2', name: 'Fern Hollow', x: -12, z: -10 },
  { id: 'clearing_3', name: 'Twilight Grove', x: 14, z: -8 },
  { id: 'clearing_4', name: 'Stone Circle', x: -5, z: 12 },
]
const BILLBOARD_WIDTH = 4
const BILLBOARD_HEIGHT = 3

// --- Scene ---
const canvas = document.getElementById('canvas')
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0d1510)
scene.fog = new THREE.Fog(0x0d1510, 15, 45)

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 100)
camera.position.set(2, 1.6, 2)

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap

// --- Lights ---
const ambient = new THREE.AmbientLight(0x2a352a, 0.6)
scene.add(ambient)
const sun = new THREE.DirectionalLight(0xe8e4c4, 0.7)
sun.position.set(8, 20, 8)
sun.castShadow = true
sun.shadow.mapSize.set(1024, 1024)
sun.shadow.camera.near = 0.5
sun.shadow.camera.far = 50
sun.shadow.camera.left = -25
sun.shadow.camera.right = 25
sun.shadow.camera.top = 25
sun.shadow.camera.bottom = -25
sun.shadow.bias = -0.0001
scene.add(sun)

// --- Ground ---
const groundGeo = new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE, 20, 20)
const groundMat = new THREE.MeshStandardMaterial({
  color: 0x1a2518,
  roughness: 0.95,
  metalness: 0,
})
const ground = new THREE.Mesh(groundGeo, groundMat)
ground.rotation.x = -Math.PI / 2
ground.receiveShadow = true
scene.add(ground)

// --- Trees (simple trunk + foliage) ---
const trunkGeo = new THREE.CylinderGeometry(0.25, 0.35, 2, 6)
const trunkMat = new THREE.MeshStandardMaterial({ color: 0x2a1f15, roughness: 0.9 })
const foliageGeo = new THREE.ConeGeometry(1.2, 2.5, 6)
const foliageMat = new THREE.MeshStandardMaterial({ color: 0x1a3020, roughness: 0.9 })

const treeGroup = new THREE.Group()
const rng = (seed) => {
  let s = seed
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff
    return s / 0x7fffffff
  }
}
const random = rng(42)

for (let i = 0; i < TREES_COUNT; i++) {
  const tree = new THREE.Group()
  const trunk = new THREE.Mesh(trunkGeo, trunkMat)
  trunk.castShadow = true
  trunk.position.y = 1
  tree.add(trunk)
  const foliage = new THREE.Mesh(foliageGeo, foliageMat)
  foliage.castShadow = true
  foliage.position.y = 2 + random() * 0.5
  tree.add(foliage)
  const x = (random() - 0.5) * GROUND_SIZE * 0.9
  const z = (random() - 0.5) * GROUND_SIZE * 0.9
  tree.position.set(x, 0, z)
  tree.rotation.y = random() * Math.PI * 2
  treeGroup.add(tree)
}
scene.add(treeGroup)

// --- Room billboards (room background images, always face the camera) ---
const loader = new THREE.TextureLoader()

function makeFallbackTexture(name) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 192
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#1a3020'
  ctx.fillRect(0, 0, 256, 192)
  ctx.strokeStyle = '#4a6a4a'
  ctx.lineWidth = 4
  ctx.strokeRect(2, 2, 252, 188)
  ctx.fillStyle = '#a0c0a0'
  ctx.font = '24px Georgia'
  ctx.textAlign = 'center'
  ctx.fillText(name, 128, 96)
  const tex = new THREE.CanvasTexture(canvas)
  tex.needsUpdate = true
  return tex
}

const roomMeshes = ROOMS.map((r) => {
  const planeGeo = new THREE.PlaneGeometry(BILLBOARD_WIDTH, BILLBOARD_HEIGHT)
  const mat = new THREE.MeshBasicMaterial({
    map: null,
    side: THREE.DoubleSide,
    transparent: true,
    alphaTest: 0.1,
  })
  const mesh = new THREE.Mesh(planeGeo, mat)
  mesh.position.set(r.x, BILLBOARD_HEIGHT / 2, r.z)
  mesh.userData = r
  scene.add(mesh)
  loader.load(
    `rooms/${r.id}.png`,
    (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace
      mat.map = tex
      mat.needsUpdate = true
    },
    undefined,
    () => {
      mat.map = makeFallbackTexture(r.name)
      mat.needsUpdate = true
    }
  )
  return { mesh, ...r }
})

// --- Controls ---
const controls = new PointerLockControls(camera, document.body)
let moveForward = false, moveBack = false, moveLeft = false, moveRight = false

canvas.addEventListener('click', () => canvas.requestPointerLock())
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === canvas) {
    controls.connect()
  } else {
    controls.disconnect()
  }
})

document.addEventListener('keydown', (e) => {
  switch (e.code) {
    case 'KeyW': moveForward = true; break
    case 'KeyS': moveBack = true; break
    case 'KeyA': moveLeft = true; break
    case 'KeyD': moveRight = true; break
  }
})
document.addEventListener('keyup', (e) => {
  switch (e.code) {
    case 'KeyW': moveForward = false; break
    case 'KeyS': moveBack = false; break
    case 'KeyA': moveLeft = false; break
    case 'KeyD': moveRight = false; break
  }
})

// --- HUD ---
const hud = document.getElementById('hud')
let lastEKey = false

function updateHUD() {
  const pos = camera.position
  let nearest = null
  let nearestDist = ROOM_LABEL_DISTANCE
  for (const r of roomMeshes) {
    const dx = r.x - pos.x
    const dz = r.z - pos.z
    const d = Math.sqrt(dx * dx + dz * dz)
    if (d < nearestDist) {
      nearestDist = d
      nearest = r
    }
  }
  if (nearest) {
    hud.textContent = nearest.name
    hud.classList.toggle('near', nearestDist <= ROOM_ENTER_DISTANCE)
  } else {
    hud.textContent = 'Walk to a glowing orb to find a room'
    hud.classList.remove('near')
  }
  return nearest
}

function tryEnterRoom(nearest) {
  if (!nearest) return
  const pos = camera.position
  const dx = nearest.x - pos.x
  const dz = nearest.z - pos.z
  const d = Math.sqrt(dx * dx + dz * dz)
  if (d <= ROOM_ENTER_DISTANCE) {
    console.log('[POC] sendMove(%s) — "%s"', nearest.id, nearest.name)
    alert('Entered: ' + nearest.name + '\n(In the real app this would call sendMove("' + nearest.id + '").)')
  }
}

document.addEventListener('keydown', (e) => {
  if (e.code === 'KeyE' && !lastEKey) {
    lastEKey = true
    tryEnterRoom(updateHUD())
  }
})
document.addEventListener('keyup', (e) => {
  if (e.code === 'KeyE') lastEKey = false
})

// --- Resize ---
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth, window.innerHeight)
})

// --- Loop ---
const dir = new THREE.Vector3()
const Y_AXIS = new THREE.Vector3(0, 1, 0)

function animate() {
  requestAnimationFrame(animate)
  const delta = 1
  // A/D turn the camera; W/S move forward/back in look direction
  if (moveLeft) camera.rotateOnWorldAxis(Y_AXIS, TURN_SPEED * delta)
  if (moveRight) camera.rotateOnWorldAxis(Y_AXIS, -TURN_SPEED * delta)
  if (controls.isLocked) {
    controls.getDirection(dir)
  } else {
    camera.getWorldDirection(dir)
  }
  dir.y = 0
  dir.normalize()
  if (moveForward) camera.position.addScaledVector(dir, MOVE_SPEED * delta)
  if (moveBack) camera.position.addScaledVector(dir, -MOVE_SPEED * delta)
  camera.position.y = 1.6
  roomMeshes.forEach(({ mesh }) => {
    mesh.lookAt(camera.position)
  })
  updateHUD()
  renderer.render(scene, camera)
}
animate()
