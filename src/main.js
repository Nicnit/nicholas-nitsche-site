import './style.css'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { CharacterControls } from './characterControls.js'
import { KeyDisplay, ANIMATIONS, CHARACTER_MODEL_FILE, CHARACTER_SCALE, MODEL_JUMP_FREEZE_FRAME, ENABLE_RUNNING } from './utils.js'

// OUTLINE SHADER CONSTANTS
const ENABLE_OUTLINE_SHADER = false  // Set to false to disable outline shader globally
const CHARACTER_OUTLINE_THICKNESS = 0.05  // Adjust this value to change character outline thickness

// PROXIMITY INTERACTION CONSTANTS
const ENABLE_PROXIMITY_ICONS = true  // Set to false to disable proximity icons
const PROXIMITY_THRESHOLD = 5  // Distance to trigger icon and walking zone (easily adjustable)
const ICON_SIZE = 0.8  // Icon sprite size
const ICON_BOB_SPEED = 2  // Animation speed
const ICON_BOB_AMPLITUDE = 0.15  // Vertical movement range
const ICON_HEIGHT_OFFSET = 2.5  // Height above object

// JUMP CONSTANTS
const ENABLE_JUMPING = true  // Set to false to disable jumping
const JUMP_HEIGHT = .4  // Maximum jump height in units
const JUMP_DURATION = 0.5  // Total time for jump (up and down) in seconds

// ENVIRONMENT TRANSFORM CONSTANTS (easily changeable)
const ENVIRONMENT_POSITION = new THREE.Vector3(0, 0, 0)  // X, Y, Z position
const ENVIRONMENT_ROTATION = new THREE.Euler(0, 0, 0)     // X, Y, Z rotation in radians
const ENVIRONMENT_SCALE = new THREE.Vector3(1, 1, 1)      // X, Y, Z scale

// SCENE
const scene = new THREE.Scene()
scene.background = new THREE.Color(0xa8def0)

// Track if character is near interactable (for jump prevention)
let isCharacterNearInteractable = false

// Store environment meshes for collision detection
const environmentCollisionMeshes = []

// CAMERA
const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.y = 5;
camera.position.z = 5;
camera.position.x = 0;

// RENDERER
const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('#bg') });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
renderer.shadowMap.enabled = true

// CONTROLS
const orbitControls = new OrbitControls(camera, renderer.domElement);
orbitControls.enableDamping = true
orbitControls.minDistance = 5
orbitControls.maxDistance = 15
orbitControls.enablePan = false
orbitControls.maxPolarAngle = Math.PI / 2 - 0.05
orbitControls.update();

// LIGHTS
scene.add(new THREE.AmbientLight(0xffffff, 0.7))

const dirLight = new THREE.DirectionalLight(0xffffff, 1)
dirLight.position.set(- 60, 100, - 10);
dirLight.castShadow = true;
dirLight.shadow.camera.top = 50;
dirLight.shadow.camera.bottom = - 50;
dirLight.shadow.camera.left = - 50;
dirLight.shadow.camera.right = 50;
dirLight.shadow.camera.near = 0.1;
dirLight.shadow.camera.far = 200;
dirLight.shadow.mapSize.width = 4096;
dirLight.shadow.mapSize.height = 4096;
scene.add(dirLight);

// PROXIMITY ICON CLASS
class ProximityIcon {
    constructor(scene, texture, targetObject) {
        this.scene = scene;
        this.targetObject = targetObject;
        this.visible = false;
        this.bobTime = 0;
        
        // Create sprite material with texture
        const spriteMaterial = new THREE.SpriteMaterial({
            map: texture,
            transparent: true,
            opacity: 0,
            depthTest: false,  // Always render on top
            depthWrite: false
        });
        
        this.sprite = new THREE.Sprite(spriteMaterial);
        this.sprite.scale.set(ICON_SIZE, ICON_SIZE, 1);
        this.scene.add(this.sprite);
        
        this.targetOpacity = 0;
        this.currentOpacity = 0;
    }
    
    update(deltaTime, characterPos, cameraPos) {
        if (!ENABLE_PROXIMITY_ICONS) return;
        
        // Check proximity
        const distance = characterPos.distanceTo(this.targetObject.position);
        const shouldShow = distance < PROXIMITY_THRESHOLD;
        
        // Update target opacity
        this.targetOpacity = shouldShow ? 1 : 0;
        
        // Smooth fade
        const fadeSpeed = 5;
        this.currentOpacity += (this.targetOpacity - this.currentOpacity) * fadeSpeed * deltaTime;
        this.sprite.material.opacity = this.currentOpacity;
        
        if (this.currentOpacity > 0.01) {
            // Update bobbing animation
            this.bobTime += deltaTime * ICON_BOB_SPEED;
            const bobOffset = Math.sin(this.bobTime) * ICON_BOB_AMPLITUDE;
            
            // Position icon above target object
            this.sprite.position.copy(this.targetObject.position);
            this.sprite.position.y += ICON_HEIGHT_OFFSET + bobOffset;
            
            // Billboard effect - face camera
            this.sprite.quaternion.copy(camera.quaternion);
        }
    }
    
    isVisible() {
        return this.currentOpacity > 0.5;
    }
    
    getTargetObject() {
        return this.targetObject;
    }
    
    destroy() {
        this.scene.remove(this.sprite);
        this.sprite.material.dispose();
    }
}

// FLOOR
generateFloor()

// LOAD ENVIRONMENT MODELS
loadEnvironmentModels()

// MODEL WITH ANIMATIONS
var characterControls
new GLTFLoader().load(`/models/${CHARACTER_MODEL_FILE}`, function (gltf) {
    const model = gltf.scene;
    
    // Scale down the character model (adjust the scale factor as needed)
    model.scale.set(CHARACTER_SCALE, CHARACTER_SCALE, CHARACTER_SCALE);
    
    model.traverse(function (object) {
        if (object.isMesh || object.isSkinnedMesh) {
            console.log('Found mesh:', object.type, 'isSkinnedMesh:', object.isSkinnedMesh);
            object.castShadow = true;
            // Ensure geometry has proper normals for solidify effect
            object.geometry.computeVertexNormals();
            if (ENABLE_OUTLINE_SHADER) {
                solidify(object, CHARACTER_OUTLINE_THICKNESS);
            }
        }
    });
    scene.add(model);

    const gltfAnimations = gltf.animations;
    const mixer = new THREE.AnimationMixer(model);
    const animationsMap = new Map()
    gltfAnimations.filter(a => a.name != 'TPose').forEach((a) => {
        animationsMap.set(a.name, mixer.clipAction(a))
    })

    characterControls = new CharacterControls(model, mixer, animationsMap, orbitControls, camera, ANIMATIONS.IDLE, JUMP_HEIGHT, JUMP_DURATION, MODEL_JUMP_FREEZE_FRAME, environmentCollisionMeshes)
});


// CONTROL KEYS
const keysPressed = {  }
const keyDisplayQueue = new KeyDisplay();

// Debug display for character controls
const debugDiv = document.createElement('div');
debugDiv.style.position = 'absolute';
debugDiv.style.top = '10px';
debugDiv.style.left = '10px';
debugDiv.style.color = 'white';
debugDiv.style.backgroundColor = 'rgba(0,0,0,0.7)';
debugDiv.style.padding = '10px';
debugDiv.style.fontFamily = 'monospace';
debugDiv.style.fontSize = '12px';
debugDiv.style.zIndex = '1000';
debugDiv.innerHTML = 'Character Controls Debug<br>Waiting for model to load...';
document.body.appendChild(debugDiv);
document.addEventListener('keydown', (event) => {
    keyDisplayQueue.down(event.key)
    
    // Handle E key for interaction (toggle open/close)
    if (event.key.toLowerCase() === 'e') {
        if (messageVisible) {
            hideInteractionMessage();
        } else if (currentInteractableObject) {
            showInteractionMessage(currentInteractableObject);
        }
        return;
    }
    
    // Handle ESC key to close message
    if (event.key === 'Escape') {
        hideInteractionMessage();
        return;
    }
    
    // Handle Spacebar for jumping (disabled when near interactables)
    if (event.key === ' ' && ENABLE_JUMPING && characterControls && !isCharacterNearInteractable) {
        characterControls.startJump();
        return;
    }
    
    // Track key presses
    keysPressed[event.key.toLowerCase()] = true
}, false);
document.addEventListener('keyup', (event) => {
    keyDisplayQueue.up(event.key);
    keysPressed[event.key.toLowerCase()] = false
}, false);

const clock = new THREE.Clock();
// ANIMATE
function animate() {
    let mixerUpdateDelta = clock.getDelta();
    if (characterControls) {
        // Check if character is near any interactable object
        const nearInteractable = isNearInteractable(characterControls.model.position);
        isCharacterNearInteractable = nearInteractable; // Store for jump prevention
        characterControls.update(mixerUpdateDelta, keysPressed, nearInteractable);
    }
    
    // Update proximity icons
    if (ENABLE_PROXIMITY_ICONS && characterControls && proximityIcons.length > 0) {
        const characterPos = characterControls.model.position;
        const cameraPos = camera.position;
        
        proximityIcons.forEach(icon => {
            icon.update(mixerUpdateDelta, characterPos, cameraPos);
        });
        
        // Update which object is currently interactable
        updateCurrentInteractable();
    }
    
    orbitControls.update()
    renderer.render(scene, camera);
    requestAnimationFrame(animate);
}
document.body.appendChild(renderer.domElement);
animate();

// RESIZE HANDLER
function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    keyDisplayQueue.updatePosition()
}
window.addEventListener('resize', onWindowResize);

function generateFloor() {
    // TEXTURES
    const textureLoader = new THREE.TextureLoader();
    const placeholder = textureLoader.load("/textures/placeholder/placeholder.png");
    const sandBaseColor = textureLoader.load("/textures/sand/Sand 002_COLOR.jpg");
    const sandNormalMap = textureLoader.load("/textures/sand/Sand 002_NRM.jpg");
    const sandHeightMap = textureLoader.load("/textures/sand/Sand 002_DISP.jpg");
    const sandAmbientOcclusion = textureLoader.load("/textures/sand/Sand 002_OCC.jpg");

    const WIDTH = 80
    const LENGTH = 80

    // Create a box geometry for the floor to give it thickness for solidify effect
    const geometry = new THREE.BoxGeometry(WIDTH, 0.5, LENGTH);
    const material = new THREE.MeshStandardMaterial(
        {
            map: sandBaseColor, normalMap: sandNormalMap,
            displacementMap: sandHeightMap, displacementScale: 0.1,
            aoMap: sandAmbientOcclusion
        })
    wrapAndRepeatTexture(material.map)
    wrapAndRepeatTexture(material.normalMap)
    wrapAndRepeatTexture(material.displacementMap)
    wrapAndRepeatTexture(material.aoMap)

    const solidMaterial = new THREE.MeshStandardMaterial({ color: 0x00ff00 });
    const floor = new THREE.Mesh(geometry, solidMaterial)
    floor.receiveShadow = true
    floor.position.y = -0.25 // Position so the top is at y=0
    scene.add(floor)
    
    // Solidify the floor
    // solidify(floor, 1);
}

function wrapAndRepeatTexture (map) {
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.repeat.x = map.repeat.y = 10
}

// LOAD ENVIRONMENT MODELS (Opaque and Transparent parts)
function loadEnvironmentModels() {
    const gltfLoader = new GLTFLoader();
    
    // Load the opaque environment model
    gltfLoader.load('/Environment/Combined_Environment_Opaque.glb', function(gltf) {
        console.log('Combined_Environment_Opaque loaded:', gltf);
        const opaqueModel = gltf.scene;
        
        // Apply configurable transform
        opaqueModel.position.copy(ENVIRONMENT_POSITION);
        opaqueModel.rotation.copy(ENVIRONMENT_ROTATION);
        opaqueModel.scale.copy(ENVIRONMENT_SCALE);
        
        // Enable shadows and store meshes for collision
        opaqueModel.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                
                // Add to collision meshes array
                environmentCollisionMeshes.push(child);
                
                console.log('Opaque mesh:', child.name, 'Material:', child.material?.name);
            }
        });
        
        scene.add(opaqueModel);
        console.log('Opaque environment added to scene');
        console.log('Total collision meshes:', environmentCollisionMeshes.length);
        
    }, undefined, function(error) {
        console.error('Error loading opaque environment:', error);
    });
    
    // Load the transparent environment model
    gltfLoader.load('/Environment/Combined_Environment_Transparent.glb', function(gltf) {
        console.log('Combined_Environment_Transparent loaded:', gltf);
        const transparentModel = gltf.scene;
        
        // Apply the exact same configurable transform
        transparentModel.position.copy(ENVIRONMENT_POSITION);
        transparentModel.rotation.copy(ENVIRONMENT_ROTATION);
        transparentModel.scale.copy(ENVIRONMENT_SCALE);
        
        // Configure transparent materials and enable shadows
        transparentModel.traverse((child) => {
            if (child.isMesh) {
                // Ensure transparency is properly configured
                if (child.material) {
                    child.material.transparent = true;
                    // Keep existing opacity or set a default
                    if (child.material.opacity === undefined || child.material.opacity === 1) {
                        child.material.opacity = 0.5; // Default semi-transparent
                    }
                    child.material.needsUpdate = true;
                }
                child.castShadow = true;
                child.receiveShadow = true;
                
                // Add to collision meshes array
                environmentCollisionMeshes.push(child);
                
                console.log('Transparent mesh:', child.name, 'Material:', child.material?.name, 'Opacity:', child.material?.opacity);
            }
        });
        
        scene.add(transparentModel);
        console.log('Transparent environment added to scene');
        console.log('Total collision meshes:', environmentCollisionMeshes.length);
        
    }, undefined, function(error) {
        console.error('Error loading transparent environment:', error);
    });
}

// SHADER (yt1 shader)
// Call on mesh to solidify
const solidify = (mesh, thickness = 0.02) => {
  // Ensure the mesh has proper normals
  if (!mesh.geometry.attributes.normal) {
    mesh.geometry.computeVertexNormals();
  }
  
  const geometry = mesh.geometry.clone(); // Clone to avoid modifying original
  
  // Check if this mesh needs skinning support
  const needsSkinning = mesh.isSkinnedMesh;
  
  const material = new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      ${needsSkinning ? `
        #include <skinning_pars_vertex>
      ` : ''}
      
      void main() {
        ${needsSkinning ? `
          #include <beginnormal_vertex>
          #include <skinbase_vertex>
          #include <skinnormal_vertex>
          
          #include <begin_vertex>
          #include <skinning_vertex>
          
          // Apply outline offset AFTER skinning, using bone-transformed normal
          transformed = transformed + objectNormal * ${thickness.toFixed(6)};
          
          #include <project_vertex>
        ` : `
          #include <begin_vertex>
          // Apply outline offset
          transformed = position + normal * ${thickness.toFixed(6)};
          
          #include <project_vertex>
        `}
      }
    `,
    fragmentShader: /* glsl */ `
      void main() {
        gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
      }
    `,
    side: THREE.BackSide
  })

  let outline;
  
  // Check if this is a SkinnedMesh (for animated character models)
  if (mesh.isSkinnedMesh) {
    // Create a SkinnedMesh for animated models
    outline = new THREE.SkinnedMesh(geometry, material);
    
    // Copy skeleton and bind matrix from original mesh
    outline.skeleton = mesh.skeleton;
    outline.bindMatrix = mesh.bindMatrix;
    outline.bindMatrixInverse = mesh.bindMatrixInverse;
    
    // Add as child of the mesh's parent to inherit transformations and animations
    if (mesh.parent) {
      mesh.parent.add(outline);
    } else {
      scene.add(outline);
    }
  } else {
    // Create regular Mesh for static objects (cube, floor)
    outline = new THREE.Mesh(geometry, material);
    outline.position.copy(mesh.position);
    outline.rotation.copy(mesh.rotation);
    outline.quaternion.copy(mesh.quaternion);
    outline.scale.copy(mesh.scale);
    scene.add(outline);
  }
}

// FINAL ADD MODEL METHOD (yt1 shader)
const addModel = (mesh) => {  

}

// SIMPLE CUBE (yt1 shader)
const cubeGeometry = new THREE.BoxGeometry(2, 2, 2);
const cubeMaterial = new THREE.MeshStandardMaterial({ color: 0x00ff00 });
const cube = new THREE.Mesh(cubeGeometry, cubeMaterial);
cube.position.set(5, 1, 0); // Position the cube to the right of the character
cube.castShadow = true;
cube.receiveShadow = true;

// Tag cube as interactable with custom message
cube.userData.interactable = true;
cube.userData.message = "This is a mysterious green cube. What could it be for?";

scene.add(cube);

// Ensure cube has proper normals and solidify it
cube.geometry.computeVertexNormals();
if (ENABLE_OUTLINE_SHADER) {
    solidify(cube, 0.1);
}

// PROXIMITY ICON SYSTEM
const interactableObjects = [];
const proximityIcons = [];

// Load icon texture and setup proximity icons
if (ENABLE_PROXIMITY_ICONS) {
    const textureLoader = new THREE.TextureLoader();
    textureLoader.load('/EtoInteract.png', (texture) => {
        // Add cube as interactable
        interactableObjects.push(cube);
        const cubeIcon = new ProximityIcon(scene, texture, cube);
        proximityIcons.push(cubeIcon);
        
        console.log('Proximity icon system initialized');
    }, undefined, (error) => {
        console.error('Error loading proximity icon texture:', error);
    });
}

// INTERACTION MESSAGE SYSTEM
let currentInteractableObject = null;
let messageVisible = false;

// Show interaction message
function showInteractionMessage(object) {
    const message = object.userData.message || "No message set for this object.";
    const messageText = document.getElementById('message-text');
    const messageDiv = document.getElementById('interaction-message');
    
    if (messageText && messageDiv) {
        messageText.textContent = message;
        messageDiv.classList.remove('hidden');
        messageDiv.classList.add('visible');
        messageVisible = true;
    }
}

// Hide interaction message
function hideInteractionMessage() {
    const messageDiv = document.getElementById('interaction-message');
    if (messageDiv) {
        messageDiv.classList.remove('visible');
        messageDiv.classList.add('hidden');
        messageVisible = false;
    }
}

// Update which object is currently interactable
function updateCurrentInteractable() {
    currentInteractableObject = null;
    for (let i = 0; i < proximityIcons.length; i++) {
        if (proximityIcons[i].isVisible()) {
            currentInteractableObject = proximityIcons[i].getTargetObject();
            break;
        }
    }
}

// Check if character is within walk zone of any interactable object
// Reuses proximityIcons array to avoid redundant scene traversal
function isNearInteractable(characterPos) {
    for (let i = 0; i < proximityIcons.length; i++) {
        const targetObject = proximityIcons[i].getTargetObject();
        const distance = characterPos.distanceTo(targetObject.position);
        if (distance <= PROXIMITY_THRESHOLD) {
            return true;
        }
    }
    return false;
}