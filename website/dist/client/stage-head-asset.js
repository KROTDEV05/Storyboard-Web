import * as THREE from "./three.module.js";

// Geometry layout after fitting the CC0 MakeHuman meshes to the actor rig, in metres.
const layout = {
  "male": {
    "offset": 0,
    "vertexCount": 4432,
    "indexCount": 25284,
    "eye": {
      "x": 0.032019,
      "y": 0.014863,
      "z": 0.074185,
      "rx": 0.01593,
      "ry": 0.015417,
      "rz": 0.015515
    }
  },
  "female": {
    "offset": 94888,
    "vertexCount": 4496,
    "indexCount": 25668,
    "eye": {
      "x": 0.030719,
      "y": 0.014851,
      "z": 0.06674,
      "rx": 0.015113,
      "ry": 0.014473,
      "rz": 0.01514
    }
  }
};
const hands = {"male": {"offset": 0, "vertexCount": 1885, "indexCount": 9846}, "female": {"offset": 38542, "vertexCount": 1888, "indexCount": 9864}};
const asset = name => new URL("./cast/" + name, import.meta.url);
const frames = {};
let meshBytes, handBytes;
let loading;

async function readImage(name) {
  const img = new Image();
  img.src = asset(name).href;
  await img.decode();
  return img;
}

export function prepareHeadAssets() {
  if (!loading) {
    loading = (async () => {
      const [buffer, male, female, handBuffer, malePalm, femalePalm] = await Promise.all([
        fetch(asset("head-shapes.bin")).then(response => {
          if (!response.ok) throw Error("Cannot load head shapes");
          return response.arrayBuffer();
        }), readImage("male-head.webp"), readImage("female-head.webp"),
        fetch(asset("hand-shapes.bin")).then(r => { if (!r.ok) throw Error("Cannot load hands"); return r.arrayBuffer(); }),
        readImage("male-hand.webp"), readImage("female-hand.webp")
      ]);
      meshBytes = buffer;
      handBytes = handBuffer;
      frames.malePalm = malePalm;
      frames.femalePalm = femalePalm;
      frames.male = male;
      frames.female = female;
    })().catch(error => { loading = null; throw error; });
  }
  return loading;
}

function sex(character) {
  return character === "hero" || character === "male" ? "male" : "female";
}

export function makeHeadMap(character) { return makeMap(frames[sex(character)]); }
export function makeHandMap(character) { return makeMap(frames[sex(character) + "Palm"]); }

function makeMap(image) {
  const texture = new THREE.Texture(image);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export function headEyes(character) {
  return layout[sex(character)].eye;
}

export function makeHeadGeometry(character) {
  return unpackMesh(layout[sex(character)], meshBytes);
}

function unpackMesh({offset,vertexCount,indexCount}, bytes) {
  const pos = new Int16Array(bytes, offset, vertexCount * 3);
  const uv = new Uint16Array(bytes, offset + pos.byteLength, vertexCount * 2);
  const indices = new Uint16Array(bytes, offset + pos.byteLength + uv.byteLength, indexCount);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(Float32Array.from(pos, coordinate => coordinate / 100000), 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2, true));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  return geometry;
}

export function makeHandGeometry(character, side = 1, grip = 0) {
  const mesh = unpackMesh(hands[sex(character)], handBytes);
  const positions = mesh.getAttribute("position");
  const bend = Math.max(0, Math.min(1, grip));
  for (let i = 0; i < positions.count; i++) {
    let x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    // Bend each distal finger around its knuckle toward the palm. The thumb closes diagonally.
    const thumb = x < -.043 && y < -.048 && z < -.006;
    if (thumb) {
      const weight = Math.min(1, Math.max(0, (-y - .045) / .066));
      x += .034 * bend * weight;
      z -= .018 * bend * weight;
    } else if (y < -.088 && bend > 0) {
      const reach = -y - .088;
      const theta = Math.min(2.3, reach * 24) * bend;
      const radius = reach / Math.max(.00001, theta);
      y = -.088 - radius * Math.sin(theta);
      z -= radius * (1 - Math.cos(theta));
    }
    positions.setXYZ(i, side < 0 ? -x : x, y, z);
  }
  if (side < 0) {
    const indices = mesh.index.array.slice();
    for (let i = 0; i < indices.length; i += 3) {
      [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
    }
    mesh.setIndex(new THREE.BufferAttribute(indices, 1));
  }
  mesh.computeVertexNormals();
  return mesh;
}
