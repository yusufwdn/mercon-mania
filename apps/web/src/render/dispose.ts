import { Group, Material, Mesh, MeshStandardMaterial, Sprite, SpriteMaterial } from "three";
import { isSharedTexture } from "./textureLibrary";

/**
 * Melepas geometri, material, dan tekstur sebuah objek beserta seluruh anaknya dari
 * memori GPU. Three.js tidak melakukannya otomatis; tanpa ini, mengganti ronde
 * berkali-kali membuat memori GPU terus naik.
 *
 * Dipanggil dari: GameView (ganti ronde) dan CharacterPreview (ganti baju, tutup layar).
 * Tekstur dari textureLibrary dilewati karena dipakai bersama semua ronde.
 */
export function disposeObjectTree(root: Group): void {
  const materials = new Set<Material>();
  root.traverse((object) => {
    // Sprite (label pemain) memakai geometri bawaan Three.js yang dipakai bersama semua
    // sprite, jadi hanya material dan teksturnya yang dilepas.
    if (object instanceof Sprite) {
      materials.add(object.material);
    }
    if (object instanceof Mesh) {
      object.geometry.dispose();
      const list: Material[] = Array.isArray(object.material) ? object.material : [object.material];
      list.forEach((material) => materials.add(material));
    }
  });
  materials.forEach((material) => {
    const isTextured = material instanceof MeshStandardMaterial || material instanceof SpriteMaterial;
    if (isTextured && material.map !== null && !isSharedTexture(material.map)) {
      material.map.dispose();
    }
    material.dispose();
  });
}
