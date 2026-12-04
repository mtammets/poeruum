import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Keep articulated pieces independent, but submit each stationary material as
// one mesh. Window frames, roof boards and ornaments do not need separate draws.
export function batchChristmasMeshes(root: T.Object3D, animated: ReadonlySet<T.Object3D>, resources: T.BufferGeometry[]) {
  root.updateWorldMatrix(true, true)
  const inverse = root.matrixWorld.clone().invert()
  const batches = new Map<string, T.Mesh<T.BufferGeometry, T.Material>[]>()
  const visit = (parent: T.Object3D) => {
    for (const child of [...parent.children]) {
      if (animated.has(child)) {
        batchChristmasMeshes(child, animated, resources)
        continue
      }
      if (child instanceof T.Mesh && !(child instanceof T.InstancedMesh) && !Array.isArray(child.material)) {
        const key = `${child.material.id}:${child.castShadow}:${child.receiveShadow}`
        const batch = batches.get(key) ?? []
        batch.push(child)
        batches.set(key, batch)
      }
      visit(child)
    }
  }
  visit(root)
  for (const batch of batches.values()) {
    if (batch.length < 2) continue
    const pieces = batch.map(object => {
      const geometry = object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone()
      return geometry.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse, object.matrixWorld))
    })
    const combined = mergeGeometries(pieces, false)
    pieces.forEach(geometry => geometry.dispose())
    if (!combined) continue
    combined.computeBoundingSphere()
    resources.push(combined)
    const mesh = new T.Mesh(combined, batch[0].material)
    mesh.castShadow = batch[0].castShadow
    mesh.receiveShadow = batch[0].receiveShadow
    root.add(mesh)
    batch.forEach(object => object.removeFromParent())
  }
}
