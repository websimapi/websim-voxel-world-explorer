import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { createNoise2D } from 'simplex-noise';

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer();
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

// Create noise generator
const noise2D = createNoise2D();

// Optimize materials for GPU
const materials = {
  grass: new THREE.MeshLambertMaterial({ 
    color: 0x55aa55,
    flatShading: true 
  }),
  dirt: new THREE.MeshLambertMaterial({ 
    color: 0x885533,
    flatShading: true
  }),
  stone: new THREE.MeshLambertMaterial({ 
    color: 0x888888,
    flatShading: true
  })
};

// Lighting
const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
scene.add(ambientLight);
const directionalLight = new THREE.DirectionalLight(0xffffff, 0.6);
directionalLight.position.set(10, 20, 10);
scene.add(directionalLight);

// World generation
const CHUNK_SIZE = 16;
const WORLD_SIZE = 4;
const blocks = new Map();

function getHeight(x, z) {
  const scale = 20;
  const height = (noise2D(x / scale, z / scale) + 1) * 10;
  return Math.floor(height);
}

function generateWorld() {
  for (let cx = -WORLD_SIZE; cx < WORLD_SIZE; cx++) {
    for (let cz = -WORLD_SIZE; cz < WORLD_SIZE; cz++) {
      for (let x = 0; x < CHUNK_SIZE; x++) {
        for (let z = 0; z < CHUNK_SIZE; z++) {
          const worldX = cx * CHUNK_SIZE + x;
          const worldZ = cz * CHUNK_SIZE + z;
          const height = getHeight(worldX, worldZ);
          
          for (let y = 0; y < height; y++) {
            const material = y === height - 1 ? materials.grass : 
                           y > height - 4 ? materials.dirt : 
                           materials.stone;
            placeBlock(worldX, y, worldZ, material);
          }
        }
      }
    }
  }
}

// Block management
const blockGeometry = new THREE.BoxGeometry(1, 1, 1);
const maxInstances = CHUNK_SIZE * CHUNK_SIZE * WORLD_SIZE * WORLD_SIZE * 20; // Approximate max blocks

const grassInstances = new THREE.InstancedMesh(blockGeometry, materials.grass, maxInstances);
const dirtInstances = new THREE.InstancedMesh(blockGeometry, materials.dirt, maxInstances);
const stoneInstances = new THREE.InstancedMesh(blockGeometry, materials.stone, maxInstances);

scene.add(grassInstances);
scene.add(dirtInstances);
scene.add(stoneInstances);

const instanceMatrix = new THREE.Matrix4();
let grassCount = 0;
let dirtCount = 0;
let stoneCount = 0;

function placeBlock(x, y, z, material) {
  const key = `${x},${y},${z}`;
  if (!blocks.has(key)) {
    let instanceMesh;
    let count;
    
    if (material === materials.grass) {
      instanceMesh = grassInstances;
      count = grassCount++;
    } else if (material === materials.dirt) {
      instanceMesh = dirtInstances;
      count = dirtCount++;
    } else {
      instanceMesh = stoneInstances;
      count = stoneCount++;
    }

    instanceMatrix.setPosition(x, y, z);
    instanceMesh.setMatrixAt(count, instanceMatrix);
    instanceMesh.instanceMatrix.needsUpdate = true;
    
    blocks.set(key, {
      position: new THREE.Vector3(x, y, z),
      material: material,
      instanceMesh: instanceMesh,
      instanceId: count
    });
  }
}

// Improved collision detection
const playerSize = new THREE.Vector3(0.8, 1.8, 0.8); // Slightly smaller than a block
const groundTolerance = 0.01; // Small tolerance to prevent bouncing

function isBlockAt(x, y, z) {
  const key = `${Math.floor(x)},${Math.floor(y)},${Math.floor(z)}`;
  return blocks.has(key);
}

function checkVoxelCollision(position, size) {
  const minX = Math.floor(position.x - size.x / 2);
  const maxX = Math.floor(position.x + size.x / 2);
  const minY = Math.floor(position.y - size.y / 2);
  const maxY = Math.floor(position.y + size.y / 2);
  const minZ = Math.floor(position.z - size.z / 2);
  const maxZ = Math.floor(position.z + size.z / 2);
  
  for (let x = minX; x <= maxX; x++) {
    for (let y = minY; y <= maxY; y++) {
      for (let z = minZ; z <= maxZ; z++) {
        if (isBlockAt(x, y, z)) {
          return true;
        }
      }
    }
  }
  return false;
}

function getGroundHeight(x, z) {
  let maxY = -Infinity;
  const checkRadius = Math.ceil(playerSize.x / 2);
  
  for (let dx = -checkRadius; dx <= checkRadius; dx++) {
    for (let dz = -checkRadius; dz <= checkRadius; dz++) {
      for (let y = Math.floor(camera.position.y + 5); y >= Math.floor(camera.position.y - 10); y--) {
        if (isBlockAt(Math.floor(x + dx), y, Math.floor(z + dz))) {
          maxY = Math.max(maxY, y + 1); // Top of the block
          break;
        }
      }
    }
  }
  return maxY === -Infinity ? 0 : maxY;
}

// Player controls
const controls = new PointerLockControls(camera, document.body);
const velocity = new THREE.Vector3();
const direction = new THREE.Vector3();
let onGround = false;

camera.position.set(0, 20, 0);

const moveSpeed = 8;
const gravity = 25;
const jumpSpeed = 12;

const keys = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  space: false
};

document.addEventListener('click', () => {
  controls.lock();
});

document.addEventListener('keydown', (event) => {
  switch (event.code) {
    case 'KeyW': keys.forward = true; break;
    case 'KeyS': keys.backward = true; break;
    case 'KeyA': keys.left = true; break;
    case 'KeyD': keys.right = true; break;
    case 'Space': keys.space = true; break;
  }
});

document.addEventListener('keyup', (event) => {
  switch (event.code) {
    case 'KeyW': keys.forward = false; break;
    case 'KeyS': keys.backward = false; break;
    case 'KeyA': keys.left = false; break;
    case 'KeyD': keys.right = false; break;
    case 'Space': keys.space = false; break;
  }
});

// Raycasting for block interaction
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();

document.addEventListener('mousedown', (event) => {
  if (!controls.isLocked) return;
  
  mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(mouse, camera);
  // Check intersection with all instanced meshes
  const intersects = raycaster.intersectObjects([grassInstances, dirtInstances, stoneInstances]);
  
  if (intersects.length > 0) {
    const intersect = intersects[0];
    const point = intersect.point;
    
    if (event.button === 0) { // Left click - place block
      const pos = point.add(intersect.face.normal);
      placeBlock(Math.round(pos.x), Math.round(pos.y), Math.round(pos.z), materials.stone);
    } else if (event.button === 2) { // Right click - remove block
      const blockPos = point.sub(intersect.face.normal);
      removeBlock(Math.round(blockPos.x), Math.round(blockPos.y), Math.round(blockPos.z));
    }
  }
});

// Prevent context menu on right click
document.addEventListener('contextmenu', (event) => event.preventDefault());

// Block removal
function removeBlock(x, y, z) {
  const key = `${x},${y},${z}`;
  const block = blocks.get(key);
  if (block) {
    block.instanceMesh.setMatrixAt(block.instanceId, new THREE.Matrix4());
    block.instanceMesh.instanceMatrix.needsUpdate = true;
    blocks.delete(key);
  }
}

// Animation loop
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  
  if (controls.isLocked) {
    const delta = clock.getDelta();
    
    // Get movement direction from input
    direction.set(0, 0, 0);
    
    if (keys.forward) direction.z -= 1;
    if (keys.backward) direction.z += 1;
    if (keys.left) direction.x -= 1;
    if (keys.right) direction.x += 1;
    
    if (direction.length() > 0) {
      direction.normalize();
      // Apply camera rotation to movement direction
      direction.applyEuler(new THREE.Euler(0, camera.rotation.y, 0));
    }
    
    // Check if we're on ground
    const groundHeight = getGroundHeight(camera.position.x, camera.position.z);
    const distanceToGround = camera.position.y - (groundHeight + playerSize.y / 2);
    onGround = distanceToGround <= groundTolerance;
    
    // Apply gravity
    if (!onGround) {
      velocity.y -= gravity * delta;
    } else {
      // Snap to ground level to prevent bouncing
      camera.position.y = groundHeight + playerSize.y / 2;
      velocity.y = 0;
    }
    
    // Handle jumping
    if (keys.space && onGround) {
      velocity.y = jumpSpeed;
      onGround = false;
    }
    
    // Calculate movement for each axis separately
    const currentPos = camera.position.clone();
    
    // X-axis movement
    if (Math.abs(direction.x) > 0) {
      const newPos = currentPos.clone();
      newPos.x += direction.x * moveSpeed * delta;
      
      if (!checkVoxelCollision(newPos, playerSize)) {
        camera.position.x = newPos.x;
      }
    }
    
    // Z-axis movement  
    if (Math.abs(direction.z) > 0) {
      const newPos = currentPos.clone();
      newPos.z += direction.z * moveSpeed * delta;
      
      if (!checkVoxelCollision(newPos, playerSize)) {
        camera.position.z = newPos.z;
      }
    }
    
    // Y-axis movement (only when not on ground)
    if (!onGround) {
      const newPos = camera.position.clone();
      newPos.y += velocity.y * delta;
      
      if (!checkVoxelCollision(newPos, playerSize)) {
        camera.position.y = newPos.y;
      } else {
        // Hit something while moving up (ceiling) or down (ground)
        if (velocity.y > 0) {
          // Hit ceiling
          velocity.y = 0;
        } else {
          // Hit ground
          onGround = true;
          velocity.y = 0;
          const groundHeight = getGroundHeight(camera.position.x, camera.position.z);
          camera.position.y = groundHeight + playerSize.y / 2;
        }
      }
    }
    
    // Prevent falling through world
    if (camera.position.y < playerSize.y / 2) {
      camera.position.y = playerSize.y / 2;
      velocity.y = 0;
      onGround = true;
    }
    
    // Update instance matrices
    grassInstances.instanceMatrix.needsUpdate = true;
    dirtInstances.instanceMatrix.needsUpdate = true;
    stoneInstances.instanceMatrix.needsUpdate = true;
  }
  
  renderer.render(scene, camera);
}

// Handle window resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Enable WebGL optimizations
renderer.setPixelRatio(window.devicePixelRatio);
renderer.physicallyCorrectLights = true;
renderer.outputEncoding = THREE.sRGBEncoding;

// Initialize
generateWorld();
animate();