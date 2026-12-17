// 人型素体（Quaternius Universal Base Characters・CC0）を読み込み、
// 「キャラの空間」の軸で骨を回す道具と、姿勢（ポーズ）の作成・混ぜ合わせを持つ。
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z)
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qi = new THREE.Quaternion()

export async function loadBody(url, onProgress) {
  const loader = new GLTFLoader()
  const g = await new Promise((ok, ng) => loader.load(url, ok, e => onProgress && e.total && onProgress(e.loaded / e.total), ng))
  let mesh = null
  g.scene.traverse(o => { if (o.isSkinnedMesh && !mesh) mesh = o })
  return { scene: g.scene, mesh }
}

// rig: 骨を名前で持ち、休みの姿勢を覚える
export function makeRig(root, mesh) {
  const bones = {}
  mesh.skeleton.bones.forEach(b => { bones[b.name] = b })
  const order = mesh.skeleton.bones.slice() // 親→子の順（gltf の並びは子が先のことがあるので深さで並べ直す）
  const depth = b => { let d = 0; let p = b.parent; while (p) { d++; p = p.parent } return d }
  order.sort((a, b) => depth(a) - depth(b))
  const rest = new Map(order.map(b => [b, b.quaternion.clone()]))
  const restPos = new Map(order.map(b => [b, b.position.clone()]))
  const rig = { root, mesh, bones, order, rest, restPos }

  // キャラの空間（root の中）での骨の向き
  rig.charQuat = (obj, out) => {
    out.identity()
    const chain = []
    let p = obj
    while (p && p !== root) { chain.push(p); p = p.parent }
    for (let i = chain.length - 1; i >= 0; i--) out.multiply(chain[i].quaternion)
    return out
  }
  // 骨をキャラの空間の軸 axis のまわりに deg 度回す（今の姿勢に重ねる）
  rig.rot = (name, axis, deg) => {
    const b = typeof name === 'string' ? bones[name] : name
    if (!b) return
    rig.charQuat(b.parent, _q)
    _qi.copy(_q).invert()
    _q2.setFromAxisAngle(axis, deg * Math.PI / 180)
    // local' = P^-1 * D * P * local
    b.quaternion.premultiply(_q).premultiply(_q2).premultiply(_qi)
  }
  rig.reset = () => { for (const b of order) { b.quaternion.copy(rest.get(b)); b.position.copy(restPos.get(b)) } }
  rig.snap = () => new Map(order.map(b => [b, b.quaternion.clone()]))
  rig.apply = m => { for (const [b, q] of m) b.quaternion.copy(q) }
  // 2つの姿勢を混ぜて今の骨に入れる
  rig.blend = (a, b, t) => { for (const bn of order) bn.quaternion.slerpQuaternions(a.get(bn), b.get(bn), t) }
  // 骨の位置（キャラの空間）
  rig.posOf = (name, out = new THREE.Vector3()) => {
    const b = bones[name]; b.updateWorldMatrix(true, false)
    out.setFromMatrixPosition(b.matrixWorld)
    root.updateWorldMatrix(true, false)
    return root.worldToLocal(out)
  }
  return rig
}

// 姿勢の作り方: [骨名, 軸, 度] を上から順に当てて、結果を覚える
export function buildPose(rig, ops) {
  rig.reset()
  for (const [n, ax, d] of ops) rig.rot(n, ax, d)
  const s = rig.snap()
  rig.reset()
  return s
}

// 頭の骨が主に動かす頂点を、頭の中心へ寄せて隠す（自作の頭と入れ替えるため）
// 戻り値: 頭の中心（メッシュの空間）と大きさ
export function hideHead(mesh, boneNames) {
  const g = mesh.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight
  const names = mesh.skeleton.bones.map(b => b.name)
  const ids = new Set(boneNames.map(n => names.indexOf(n)))
  const sel = []
  const mn = V(1e9, 1e9, 1e9), mx = V(-1e9, -1e9, -1e9), p = V(0, 0, 0)
  for (let i = 0; i < pos.count; i++) {
    let w = 0
    for (let k = 0; k < 4; k++) if (ids.has(si.getComponent(i, k))) w += sw.getComponent(i, k)
    if (w > 0.55) { sel.push(i); p.fromBufferAttribute(pos, i); mn.min(p); mx.max(p) }
  }
  const c = mn.clone().add(mx).multiplyScalar(0.5)
  for (const i of sel) pos.setXYZ(i, c.x, c.y - (mx.y - mn.y) * 0.1, c.z)
  pos.needsUpdate = true
  g.computeBoundingSphere()
  return { center: c, size: mx.clone().sub(mn) }
}

// 首から上の頂点を、首の付け根の1点へ畳んで隠す（頭を骨から離して動かす妖怪用）
export function hideBonesTo(mesh, boneNames) {
  const g = mesh.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight
  const names = mesh.skeleton.bones.map(b => b.name)
  const ids = new Set(boneNames.map(n => names.indexOf(n)))
  const sel = []
  let minY = 1e9, maxY = -1e9
  const p = V(0, 0, 0)
  for (let i = 0; i < pos.count; i++) {
    let w = 0
    for (let k = 0; k < 4; k++) if (ids.has(si.getComponent(i, k))) w += sw.getComponent(i, k)
    if (w > 0.55) { sel.push(i); p.fromBufferAttribute(pos, i); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y) }
  }
  let cx = 0, cz = 0, n = 0
  for (const i of sel) { p.fromBufferAttribute(pos, i); if (p.y < minY + (maxY - minY) * 0.06) { cx += p.x; cz += p.z; n++ } }
  cx /= n || 1; cz /= n || 1
  for (const i of sel) pos.setXYZ(i, cx, minY - 0.005, cz)
  pos.needsUpdate = true
  g.computeBoundingSphere()
  return { base: V(cx, minY, cz) }
}
