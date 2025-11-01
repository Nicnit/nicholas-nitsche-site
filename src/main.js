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
const PROXIMITY_THRESHOLD = 1.5  // Distance to trigger icon and walking zone (easily adjustable)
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

// CHARACTER Y OFFSET CONSTANT
const CHARACTER_Y_OFFSET = 0.3  // Raise all character models by this amount

// SCENE
const scene = new THREE.Scene()
scene.background = new THREE.Color(0xa8def0)

// Track if character is near interactable (for jump prevention)
let isCharacterNearInteractable = false

// Store environment meshes for collision detection
const environmentCollisionMeshes = []

// CAMERA
const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.y = 4;
camera.position.z = 3;
camera.position.x = 0;

// RENDERER
const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('#bg') });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
renderer.shadowMap.enabled = true

// CONTROLS
const orbitControls = new OrbitControls(camera, renderer.domElement);
orbitControls.enableDamping = true
orbitControls.minDistance = 3
orbitControls.maxDistance = 12
orbitControls.enablePan = false
orbitControls.maxPolarAngle = Math.PI / 2 - 0.05
orbitControls.update();

// LIGHTS
scene.add(new THREE.AmbientLight(0xffffff, 1.5)) // Strong ambient lighting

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
    
    // Apply Y offset to raise the character
    model.position.y = CHARACTER_Y_OFFSET;
    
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

// Array to store robot mixers for animation updates
const robotMixers = [];
// Array to store robot groups for interactability
const robotGroups = [];
// Array to store robot models for rotation updates (to face character)
const robotModels = [];

const clock = new THREE.Clock();
// ANIMATE
function animate() {
    let mixerUpdateDelta = clock.getDelta();
    if (characterControls) {
        // Check if character is near any interactable object
        const nearInteractable = isNearInteractable(characterControls.model.position);
        isCharacterNearInteractable = nearInteractable; // Store for jump prevention
        characterControls.update(mixerUpdateDelta, keysPressed, nearInteractable);
        
        // Update debug display with character position and rotation
        const pos = characterControls.model.position;
        const rotationY = THREE.MathUtils.radToDeg(characterControls.model.rotation.y);
        debugDiv.innerHTML = `Character Position:<br>X: ${pos.x.toFixed(2)}<br>Y: ${pos.y.toFixed(2)}<br>Z: ${pos.z.toFixed(2)}<br>Rotation Y: ${rotationY.toFixed(2)}°`;
    }
    
    // Update robot animations
    robotMixers.forEach(mixer => {
        mixer.update(mixerUpdateDelta);
    });
    
    // Make robots look at character (Y-axis rotation only)
    if (characterControls && robotModels.length > 0) {
        const characterPos = characterControls.model.position;
        robotModels.forEach((robotModel, index) => {
            // Get robot's world position (from parent group)
            const robotGroup = robotGroups[index];
            if (robotGroup) {
                // Calculate direction from robot to character (horizontal only)
                const robotWorldPos = new THREE.Vector3();
                robotGroup.getWorldPosition(robotWorldPos);
                
                const direction = new THREE.Vector3();
                direction.subVectors(characterPos, robotWorldPos);
                direction.y = 0; // Only horizontal rotation, ignore vertical difference
                direction.normalize();
                
                // Calculate Y-axis rotation angle to face character
                const angle = Math.atan2(direction.x, direction.z);
                robotModel.rotation.y = angle;
            }
        });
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

// LOAD ENVIRONMENT MODELS (Individual Chunks)
function loadEnvironmentModels() {
    const gltfLoader = new GLTFLoader();
    
    // List of all chunk files to load
    const chunkFiles = [
        'gt_14008_1.glb',
        'gt_15757_1.glb',
        'gt_17309_1.glb',
        'gt_18745_1.glb',
        'gt_22545_1.glb',
        'gt_24011_1.glb',
        'gt_25337_1.glb',
        'gt_28303_1.glb',
        'gt_4903_1.glb',
        'gt_5625_1.glb',
        'gt_6299_1.glb',
        'gt_73_1.glb',
        'gt_7303_1.glb',
        'gt_731_1.glb',
        'gt_9454_1.glb'
    ];
    
    let loadedChunks = 0;
    const totalChunks = chunkFiles.length;
    
    // Load each chunk file
    chunkFiles.forEach((chunkFile) => {
        gltfLoader.load(`/Environment/Chunks/${chunkFile}`, function(gltf) {
            console.log(`${chunkFile} loaded`);
            const chunkModel = gltf.scene;
            
            // Apply configurable transform
            chunkModel.position.copy(ENVIRONMENT_POSITION);
            chunkModel.rotation.copy(ENVIRONMENT_ROTATION);
            chunkModel.scale.copy(ENVIRONMENT_SCALE);
            
            // Enable shadows and store meshes for collision
            chunkModel.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                    
                    // Add to collision meshes array
                    environmentCollisionMeshes.push(child);
                    
                    // Handle transparency if material has transparency
                    if (child.material && child.material.transparent) {
                        if (child.material.opacity === undefined || child.material.opacity === 1) {
                            child.material.opacity = 0.5;
                        }
                        child.material.needsUpdate = true;
                    }
                }
            });
            
            scene.add(chunkModel);
            loadedChunks++;
            
            console.log(`Chunk ${loadedChunks}/${totalChunks} loaded: ${chunkFile}`);
            if (loadedChunks === totalChunks) {
                console.log('All environment chunks loaded successfully!');
                console.log('Total collision meshes:', environmentCollisionMeshes.length);
            }
            
        }, undefined, function(error) {
            console.error(`Error loading chunk ${chunkFile}:`, error);
        });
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

// ROBOTS
// Function to load a robot at a specific position and rotation
// animationType: 'wave' or 'dance'
function loadRobot(x, y, z, rotationYDegrees, animationType = 'wave') {
    const gltfLoader = new GLTFLoader();
    gltfLoader.load('/models/Robot.glb', function(gltf) {
        const robotModel = gltf.scene;
        
        // Create a parent group to hold the robot
        // This prevents animations from overriding the rotation
        const robotGroup = new THREE.Group();
        robotGroup.position.set(x, y, z);
        // Don't set rotation on parent group - we'll rotate the model directly
        
        // Scale the robot model (not the group)
        robotModel.scale.set(0.2, 0.2, 0.2);
        
        // Enable shadows and materials
        robotModel.traverse((child) => {
            if (child.isMesh || child.isSkinnedMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                
                // Ensure materials respond to lighting
                if (child.material) {
                    child.material.needsUpdate = true;
                }
                
                if (ENABLE_OUTLINE_SHADER) {
                    child.geometry.computeVertexNormals();
                    solidify(child, CHARACTER_OUTLINE_THICKNESS);
                }
            }
        });
        
        // Reset robot model position relative to group
        robotModel.position.set(0, 0, 0);
        
        // Create a strong point light hovering above the robot
        const pointLight = new THREE.PointLight(0xffffff, 5, 50); // Strong intensity: 5, wide range: 50
        pointLight.position.set(0, 1.5, 0); // Hovering 1.5 units above robot (relative to group)
        pointLight.castShadow = false; // Shadows disabled for better performance
        
        // Add robot and light to the group, then group to scene
        robotGroup.add(robotModel);
        robotGroup.add(pointLight);
        scene.add(robotGroup);
        
        // Store robot group reference for interactability
        robotGroups.push(robotGroup);
        
        // Store robot model reference for rotation updates (to face character)
        robotModels.push(robotModel);
        
        // Mark robot as interactable
        robotGroup.userData.interactable = true;
        const animationLabel = animationType === 'dance' ? 'dancing' : 'waving';
        robotGroup.userData.message = `Hello! I'm a ${animationLabel} robot. Nice to meet you!`;
        
        // Add robot to proximity icon system if texture is already loaded
        if (proximityIconTexture && ENABLE_PROXIMITY_ICONS) {
            if (!interactableObjects.includes(robotGroup)) {
                interactableObjects.push(robotGroup);
                const robotIcon = new ProximityIcon(scene, proximityIconTexture, robotGroup);
                proximityIcons.push(robotIcon);
            }
        }
        
        console.log(`Robot loaded at (${x}, ${y}, ${z}) with rotation ${rotationYDegrees}°`);
        
        // Setup animations - mixer applied to robotModel, not robotGroup
        const gltfAnimations = gltf.animations;
        const mixer = new THREE.AnimationMixer(robotModel);
        robotMixers.push(mixer);
        
        // Log available animations for debugging (only once)
        if (robotMixers.length === 1) {
            console.log('Robot animations available:', gltfAnimations.map(a => a.name));
        }
        
        // Find and play animation based on type
        let selectedAnimation = null;
        if (animationType === 'dance') {
            // Try to find dance animation
            selectedAnimation = gltfAnimations.find(a => 
                a.name.toLowerCase().includes('dance') || 
                a.name.toLowerCase().includes('dancing')
            );
        } else {
            // Try to find waving animation
            selectedAnimation = gltfAnimations.find(a => 
                a.name.toLowerCase().includes('wave') || 
                a.name.toLowerCase().includes('waving')
            );
        }
        
        if (selectedAnimation) {
            const action = mixer.clipAction(selectedAnimation);
            action.play();
            if (robotMixers.length === 1) {
                console.log(`Playing ${animationType} animation: ${selectedAnimation.name}`);
            }
        } else {
            // Fallback to idle animation if requested animation not found
            const idleAnimation = gltfAnimations.find(a => a.name === 'RobotArmature|Robot_Idle');
            if (idleAnimation) {
                const idleAction = mixer.clipAction(idleAnimation);
                idleAction.play();
                if (robotMixers.length === 1) {
                    console.log(`${animationType} animation not found, playing idle animation`);
                }
            }
        }
        
        // Rotation will be set dynamically in animate() loop to face character
        // No fixed rotation needed
        
    }, undefined, function(error) {
        console.error('Error loading robot:', error);
    });
}

// Load waving robots at specified positions
const robotPositions = [
    { x: 16.4, z: 27.53, rotation: 25 },
    { x: 12.03, z: 23.34, rotation: 48.31 },
    { x: 25.11, z: 38.84, rotation: 4.94 },
    { x: 29.23, z: 52.79, rotation: 13.96 },
    { x: 31.24, z: 57.33, rotation: -1.51 },
    { x: 34.55, z: 69.22, rotation: -84.94 },
    { x: 21.51, z: 72.72, rotation: 24.48 },
    { x: 20.03, z: 77.02, rotation: 31.68 },
    { x: 5.94, z: 78.78, rotation: -32.5 },
    { x: 0.95, z: 73.66, rotation: 57.31 }
];

// Load robots - half wave, half dance
robotPositions.forEach((pos, index) => {
    // Alternate between wave and dance animation
    // First half use wave, second half use dance
    const animationType = index < robotPositions.length / 2 ? 'wave' : 'dance';
    loadRobot(pos.x, CHARACTER_Y_OFFSET, pos.z, pos.rotation, animationType);
});

// PROXIMITY ICON SYSTEM
const interactableObjects = [];
const proximityIcons = [];
let proximityIconTexture = null; // Store texture when loaded

// Load icon texture and setup proximity icons
if (ENABLE_PROXIMITY_ICONS) {
    const textureLoader = new THREE.TextureLoader();
    textureLoader.load('/EtoInteract.png', (texture) => {
        // Store texture for robots that load later
        proximityIconTexture = texture;
        
        // Add cube as interactable
        interactableObjects.push(cube);
        const cubeIcon = new ProximityIcon(scene, texture, cube);
        proximityIcons.push(cubeIcon);
        
        // Add all robots that are already loaded as interactables
        robotGroups.forEach((robotGroup) => {
            if (!interactableObjects.includes(robotGroup)) {
                interactableObjects.push(robotGroup);
                const robotIcon = new ProximityIcon(scene, texture, robotGroup);
                proximityIcons.push(robotIcon);
            }
        });
        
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