import { useRef, useMemo, useEffect } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Environment } from '@react-three/drei'
import { EffectComposer, Bloom, DepthOfField } from '@react-three/postprocessing'
import * as THREE from 'three'

const ARM_ANGLES = [0, 1, 2, 3].map(i => i * Math.PI / 2 + Math.PI / 4)
const ARM_R = 0.65

const KF = [
  { y: 0.30,  tX: 0,    tZ: 0,    spd: 0.20, beam: 0,    grid: 0,    dev: 0 },
  { y: 0.10,  tX: 0.10, tZ: 0.05, spd: 0.14, beam: 0,    grid: 0,    dev: 0 },
  { y: 0.70,  tX: 0.06, tZ:-0.04, spd: 0.08, beam: 0.16, grid: 0.85, dev: 1 },
  { y: 0.45,  tX:-0.05, tZ: 0.03, spd: 0.38, beam: 0.05, grid: 0.4,  dev: 1 },
  { y: 0.25,  tX: 0,    tZ: 0,    spd: 0.18, beam: 0,    grid: 0,    dev: 0 },
]

function lerpKF(a: typeof KF[0], b: typeof KF[0], t: number) {
  const k = (key: keyof typeof a) => a[key] + (b[key] - a[key]) * t
  return { y: k('y'), tX: k('tX'), tZ: k('tZ'), spd: k('spd'), beam: k('beam'), grid: k('grid'), dev: k('dev') }
}

function DroneModel({ scrollProgress, mouseX, mouseY }: { scrollProgress: number; mouseX: number; mouseY: number }) {
  const posRef   = useRef<THREE.Group>(null)
  const bodyRef  = useRef<THREE.Group>(null)
  const beamRef  = useRef<THREE.Mesh>(null)
  const gridRef  = useRef<THREE.GridHelper>(null)
  const devsRef  = useRef<THREE.Mesh[]>([])
  const propsRef = useRef<(THREE.Object3D | null)[]>([null, null, null, null])

  // ── Materials ─────────────────────────────────────────────
  const bodyMat = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#1C1916', metalness: 0.90, roughness: 0.08, envMapIntensity: 2.4,
  }), [])
  const motorMat = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#111010', metalness: 0.95, roughness: 0.05, envMapIntensity: 2.8,
  }), [])
  const armMat = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#252320', metalness: 0.84, roughness: 0.16, envMapIntensity: 2.0,
  }), [])
  const ledMat = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#D97706', emissive: '#D97706', emissiveIntensity: 5,
    metalness: 0, roughness: 0.3,
  }), [])
  const beamMat = useMemo(() => new THREE.MeshBasicMaterial({
    color: 0xD97706, transparent: true, opacity: 0, side: THREE.DoubleSide,
  }), [])
  const propMat = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#0C0B09', transparent: true, opacity: 0.72, roughness: 0.95, metalness: 0.05,
  }), [])
  const gimbalMat = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#1E1C1A', metalness: 0.82, roughness: 0.14, envMapIntensity: 1.8,
  }), [])
  const lensMat = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#080B14', metalness: 0, roughness: 0.02, transparent: true, opacity: 0.94,
  }), [])
  const panelMat = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#1a3f7a', metalness: 0.18, roughness: 0.40,
    emissive: '#0d2454', emissiveIntensity: 0.45,
    transparent: true, opacity: 0,
  }), [])
  const panelCellMat = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#2a5aaa', metalness: 0.10, roughness: 0.50,
    emissive: '#1a3880', emissiveIntensity: 0.65, transparent: true, opacity: 0,
  }), [])
  const railMat2 = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#585858', metalness: 0.80, roughness: 0.18, transparent: true, opacity: 0,
  }), [])

  // ── Geometries ────────────────────────────────────────────
  // Smooth lenticular body via LatheGeometry (r=0 at both ends → closed)
  const bodyGeom = useMemo(() => {
    const pts = [
      [0.0,   -0.078],
      [0.095, -0.074],
      [0.195, -0.032],
      [0.265,  0.008],
      [0.215,  0.050],
      [0.115,  0.082],
      [0.0,    0.092],
    ].map(([r, h]) => new THREE.Vector2(r, h))
    return new THREE.LatheGeometry(pts, 36)
  }, [])

  // Rounded tube arms via TubeGeometry
  const armGeoms = useMemo(() => ARM_ANGLES.map(a => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 0.10,  0,     Math.sin(a) * 0.10),
      new THREE.Vector3(Math.cos(a) * 0.38,  0.022, Math.sin(a) * 0.38),
      new THREE.Vector3(Math.cos(a) * ARM_R, 0.012, Math.sin(a) * ARM_R),
    ])
    return new THREE.TubeGeometry(curve, 12, 0.028, 8, false)
  }), [])

  // Solar panel grid layout (2 arrays × 4 cols × 3 rows)
  const PANEL = { W: 0.135, D: 0.092, H: 0.007, GX: 0.026, GZ: 0.030 }
  const COLS = 4, ROWS = 3
  const solarPanelPositions = useMemo(() => {
    const out: { ax: number; x: number; z: number }[] = []
    for (const ax of [-0.50, 0.50]) {
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          out.push({
            ax,
            x: ax + (c - (COLS - 1) / 2) * (PANEL.W + PANEL.GX),
            z: (r - (ROWS - 1) / 2) * (PANEL.D + PANEL.GZ),
          })
        }
      }
    }
    return out
  }, [])

  const devPositions: [number, number, number][] = [
    [-0.50 + 1 * (PANEL.W + PANEL.GX), -2.36, (0 - (ROWS - 1) / 2) * (PANEL.D + PANEL.GZ)],
    [ 0.50 - 1 * (PANEL.W + PANEL.GX), -2.36, (2 - (ROWS - 1) / 2) * (PANEL.D + PANEL.GZ)],
    [ 0.50 + 1 * (PANEL.W + PANEL.GX), -2.36, (1 - (ROWS - 1) / 2) * (PANEL.D + PANEL.GZ)],
  ]

  useEffect(() => {
    if (gridRef.current) {
      const mat = gridRef.current.material as THREE.LineBasicMaterial
      mat.transparent = true
      mat.opacity = 0
    }
  }, [])

  useFrame((state, delta) => {
    const t   = state.clock.elapsedTime
    const raw = Math.min(1, Math.max(0, scrollProgress))
    const sp  = raw * (KF.length - 1)
    const idx = Math.min(Math.floor(sp), KF.length - 2)
    const kf  = lerpKF(KF[idx], KF[idx + 1], sp - idx)
    const L   = (a: number, b: number, k: number) => a + (b - a) * k

    if (posRef.current) {
      // Fly right (x=1.5) → left (x=-1.6) as scroll progresses
      const targetX = 1.5 - raw * 3.1
      const prevX   = posRef.current.position.x
      posRef.current.position.x = L(prevX, targetX, delta * 1.8)
      posRef.current.position.y = L(posRef.current.position.y, kf.y + Math.sin(t * 0.9) * 0.055, delta * 2.5)
      const xVel = posRef.current.position.x - prevX

      if (bodyRef.current) {
        bodyRef.current.rotation.x = L(bodyRef.current.rotation.x, kf.tX - mouseY * 0.18, delta * 2.5)
        bodyRef.current.rotation.z = L(bodyRef.current.rotation.z, kf.tZ - xVel * 4 - mouseX * 0.10, delta * 2.5)
        bodyRef.current.rotation.y += kf.spd * delta
        // Subtle yaw toward mouse
        bodyRef.current.rotation.y = L(bodyRef.current.rotation.y, bodyRef.current.rotation.y + mouseX * 0.04, delta * 1.2)
      }
    }

    propsRef.current.forEach((p, i) => {
      if (p) p.rotation.y += (i % 2 ? -30 : 30) * delta
    })

    if (beamRef.current) {
      beamMat.opacity = L(beamMat.opacity, kf.beam * (1 + Math.sin(t * 2.5) * 0.08), delta * 3)
    }

    if (gridRef.current) {
      const mat = gridRef.current.material as THREE.LineBasicMaterial
      mat.opacity = L(mat.opacity, kf.grid * 0.3, delta * 2.5)
    }
    panelMat.opacity      = L(panelMat.opacity,      kf.grid * 0.92, delta * 2.5)
    panelCellMat.opacity  = L(panelCellMat.opacity,  kf.grid * 0.80, delta * 2.5)
    railMat2.opacity      = L(railMat2.opacity,       kf.grid * 0.88, delta * 2.5)

    devsRef.current.forEach((m, i) => {
      if (!m) return
      const pulse = kf.dev * (1 + Math.sin(t * 2.4 + i * 1.4) * 0.22)
      m.scale.setScalar(L(m.scale.x, pulse, delta * 4))
    })
  })

  return (
    <group ref={posRef} position={[1.5, 0.3, 0]} scale={2.0}>

      {/* ── Drone body (rotates independently) ──────────── */}
      <group ref={bodyRef}>
        <pointLight position={[0, -1.2, 0]} color="#D97706" intensity={2.5} distance={7} />

        {/* Smooth lenticular body */}
        <mesh geometry={bodyGeom}>
          <primitive object={bodyMat} attach="material" />
        </mesh>

        {/* ── 3-axis gimbal camera ─────────────────────── */}
        <group position={[0, -0.10, 0.06]}>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.009, 0.009, 0.10, 8]} />
            <primitive object={gimbalMat} attach="material" />
          </mesh>
          <mesh position={[0, -0.054, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.046, 0.007, 8, 24]} />
            <primitive object={gimbalMat} attach="material" />
          </mesh>
          <mesh position={[0, -0.054, 0]}>
            <boxGeometry args={[0.065, 0.052, 0.058]} />
            <primitive object={gimbalMat} attach="material" />
          </mesh>
          <mesh position={[0, -0.054, 0.036]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.018, 0.024, 0.020, 20]} />
            <primitive object={motorMat} attach="material" />
          </mesh>
          <mesh position={[0, -0.054, 0.047]} rotation={[Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.017, 20]} />
            <primitive object={lensMat} attach="material" />
          </mesh>
        </group>

        {/* ── Arms + motors + LED rings + propellers ───── */}
        {ARM_ANGLES.map((a, i) => {
          const ex = Math.cos(a) * ARM_R
          const ez = Math.sin(a) * ARM_R
          return (
            <group key={i}>
              {/* Rounded tube arm */}
              <mesh geometry={armGeoms[i]}>
                <primitive object={armMat} attach="material" />
              </mesh>

              {/* Motor housing */}
              <mesh position={[ex, 0.046, ez]}>
                <cylinderGeometry args={[0.088, 0.078, 0.092, 24]} />
                <primitive object={motorMat} attach="material" />
              </mesh>

              {/* Motor top cap */}
              <mesh position={[ex, 0.095, ez]}>
                <cylinderGeometry args={[0.065, 0.065, 0.010, 24]} />
                <primitive object={motorMat} attach="material" />
              </mesh>

              {/* Amber LED ring */}
              <mesh position={[ex, 0.088, ez]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.090, 0.009, 8, 48]} />
                <primitive object={ledMat} attach="material" />
              </mesh>

              {/* Propeller blades (spinning group) */}
              <group
                position={[ex, 0.110, ez]}
                ref={el => { propsRef.current[i] = el }}
              >
                <mesh>
                  <boxGeometry args={[0.42, 0.007, 0.044]} />
                  <primitive object={propMat} attach="material" />
                </mesh>
                <mesh>
                  <boxGeometry args={[0.044, 0.007, 0.42]} />
                  <primitive object={propMat} attach="material" />
                </mesh>
              </group>

              {/* Landing leg */}
              <mesh position={[Math.cos(a) * 0.50, -0.155, Math.sin(a) * 0.50]}>
                <cylinderGeometry args={[0.012, 0.012, 0.185, 8]} />
                <primitive object={armMat} attach="material" />
              </mesh>
            </group>
          )
        })}

        {/* Landing skids */}
        {[0.50, -0.50].map((z, j) => (
          <mesh key={j} position={[0, -0.252, z]}>
            <boxGeometry args={[0.95, 0.012, 0.026]} />
            <primitive object={armMat} attach="material" />
          </mesh>
        ))}
        {[0.50, -0.50].map((x, j) => (
          <mesh key={j + 2} position={[x, -0.252, 0]}>
            <boxGeometry args={[0.026, 0.012, 0.95]} />
            <primitive object={armMat} attach="material" />
          </mesh>
        ))}
      </group>

      {/* ── Scan beam (not body-rotated) ─────────────────── */}
      <mesh ref={beamRef} position={[0, -0.85, 0]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[0.60, 1.5, 32, 1, true]} />
        <primitive object={beamMat} attach="material" />
      </mesh>

      {/* ── Faint ground grid (keeps spatial reference) ──── */}
      <gridHelper
        ref={gridRef}
        args={[6, 14, '#C8C5BE', '#D8D5CE']}
        position={[0, -2.42, 0]}
      />

      {/* ── Solar panel field (fades in at detection) ────── */}
      <group position={[0, -2.40, 0]} rotation={[-Math.PI * 0.10, 0, 0]}>
        {solarPanelPositions.map((p, i) => (
          <group key={i} position={[p.x, 0, p.z]}>
            {/* Aluminium frame */}
            <mesh>
              <boxGeometry args={[PANEL.W + 0.010, PANEL.H, PANEL.D + 0.010]} />
              <primitive object={railMat2} attach="material" />
            </mesh>
            {/* Dark blue PV glass */}
            <mesh position={[0, PANEL.H * 0.5, 0]}>
              <boxGeometry args={[PANEL.W - 0.004, PANEL.H * 0.7, PANEL.D - 0.004]} />
              <primitive object={panelMat} attach="material" />
            </mesh>
            {/* Cell grid lines — horizontal */}
            {[-1, 0, 1].map(row => (
              <mesh key={`h${row}`} position={[0, PANEL.H + 0.001, row * (PANEL.D / 4)]}>
                <boxGeometry args={[PANEL.W - 0.008, 0.0015, 0.0015]} />
                <primitive object={panelCellMat} attach="material" />
              </mesh>
            ))}
            {/* Cell grid lines — vertical */}
            {[-1, 0, 1].map(col => (
              <mesh key={`v${col}`} position={[col * (PANEL.W / 4), PANEL.H + 0.001, 0]}>
                <boxGeometry args={[0.0015, 0.0015, PANEL.D - 0.008]} />
                <primitive object={panelCellMat} attach="material" />
              </mesh>
            ))}
          </group>
        ))}

        {/* Mounting rails per array */}
        {[-0.50, 0.50].map((ax, ai) => {
          const arrayW = COLS * (PANEL.W + PANEL.GX) - PANEL.GX
          return (
            <group key={ai} position={[ax, -PANEL.H * 0.5, 0]}>
              {[-1, 1].map(side => (
                <mesh key={side} position={[0, 0, side * (PANEL.D + PANEL.GZ)]}>
                  <boxGeometry args={[arrayW + 0.04, 0.010, 0.014]} />
                  <primitive object={railMat2} attach="material" />
                </mesh>
              ))}
              {/* Vertical support posts */}
              {[-1.5, -0.5, 0.5, 1.5].map((t, pi) => (
                <mesh key={pi} position={[t * (PANEL.W + PANEL.GX), -0.025, 0]}>
                  <boxGeometry args={[0.012, 0.055, 0.010]} />
                  <primitive object={railMat2} attach="material" />
                </mesh>
              ))}
            </group>
          )
        })}
      </group>

      {/* ── Deviation markers ─────────────────────────────── */}
      {devPositions.map(([x, y, z], i) => (
        <mesh
          key={i}
          position={[x, y, z]}
          ref={el => { if (el) devsRef.current[i] = el }}
          scale={0}
        >
          <sphereGeometry args={[0.075, 12, 12]} />
          <meshStandardMaterial
            color="#DC2626" emissive="#DC2626" emissiveIntensity={1.2} roughness={0.6}
          />
        </mesh>
      ))}
    </group>
  )
}

export default function DroneScene({ scrollProgress, mouseX = 0, mouseY = 0 }: { scrollProgress: number; mouseX?: number; mouseY?: number }) {
  return (
    <Canvas
      camera={{ position: [0, 0.3, 4.2], fov: 55 }}
      gl={{
        antialias: true, alpha: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.35,
      }}
      style={{ background: 'transparent', width: '100%', height: '100%' }}
    >
      <Environment preset="studio" background={false} />

      {/* Bright studio lighting for white background */}
      <ambientLight intensity={1.0} color="#FDFCFA" />
      <directionalLight position={[5, 12, 6]}  intensity={2.2} color="#FFFFFF" />
      <directionalLight position={[-4, 3, -2]} intensity={0.45} color="#F0ECE6" />
      <pointLight      position={[0, 5, 5]}   intensity={0.7}  color="#FFFFFF" distance={14} />

      <DroneModel scrollProgress={scrollProgress} mouseX={mouseX} mouseY={mouseY} />

      <EffectComposer>
        <Bloom luminanceThreshold={0.5} luminanceSmoothing={0.3} intensity={1.2} mipmapBlur />
        <DepthOfField focusDistance={0.25} focalLength={0.10} bokehScale={1.2} />
      </EffectComposer>
    </Canvas>
  )
}
