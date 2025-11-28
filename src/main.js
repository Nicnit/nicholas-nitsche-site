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
const ROTATION_SPEED = 3.0  // Radians per second for smooth rotation interpolation
const ICON_SIZE = 0.8  // Icon sprite size
const ICON_BOB_SPEED = 2  // Animation speed
const ICON_BOB_AMPLITUDE = 0.15  // Vertical movement range
const ICON_HEIGHT_OFFSET = 1.5  // Height above object (lowered by 1 unit)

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
scene.background = new THREE.Color(0x000000)

// Track if character is near interactable (for jump prevention)
let isCharacterNearInteractable = false

// Store environment meshes for collision detection
const environmentCollisionMeshes = []

// CAMERA
const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
// Initial camera position - will be set after character loads to position behind character

// RENDERER
const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('#bg') });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
renderer.shadowMap.enabled = true

// CONTROLS
const orbitControls = new OrbitControls(camera, renderer.domElement);
orbitControls.enableDamping = true
orbitControls.minDistance = 2  // Closer minimum zoom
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

// INVISIBLE WALL - 3 units behind character start position
// Character starts at (10, CHARACTER_Y_OFFSET, 15), facing 90 degrees (+X direction)
// Behind the character is -X direction, so wall at x = 7
const wallGeometry = new THREE.PlaneGeometry(50, 20); // Large wall (width, height)
const wallMaterial = new THREE.MeshStandardMaterial({ 
    visible: false // Make it invisible
});
const invisibleWall = new THREE.Mesh(wallGeometry, wallMaterial);
invisibleWall.position.set(7, 10, 15); // 3 units behind character, centered at y=10, z=15
invisibleWall.rotation.y = Math.PI / 2; // Rotate to face the character (perpendicular to X axis)
scene.add(invisibleWall);

// Add wall to collision meshes array for collision detection
environmentCollisionMeshes.push(invisibleWall);

// LOAD ENVIRONMENT MODELS
loadEnvironmentModels()

// MODEL WITH ANIMATIONS
var characterControls
const characterPath = `${import.meta.env.BASE_URL}models/${CHARACTER_MODEL_FILE}`;
console.log(`Loading character from: ${characterPath}`);
new GLTFLoader().load(characterPath, function (gltf) {
    const model = gltf.scene;
    
    // Scale down the character model (adjust the scale factor as needed)
    model.scale.set(CHARACTER_SCALE, CHARACTER_SCALE, CHARACTER_SCALE);
    
    // Set starting position (X, Y, Z)
    model.position.set(10, CHARACTER_Y_OFFSET, 15);
    
    // Set default starting rotation (90 degrees on Y axis)
    model.rotation.y = THREE.MathUtils.degToRad(90);
    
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
    
    // Position camera behind character, looking forward
    // Character is at (10, 0.3, 15) facing 90 degrees (positive X direction)
    // Behind character is in negative X direction, looking forward (positive X)
    const characterStartX = 10;
    const characterStartY = CHARACTER_Y_OFFSET;
    const characterStartZ = 15;
    const cameraDistance = 2.5; // Distance behind character
    const cameraHeight = 1.5; // Height offset above character
    
    // Calculate position behind character based on rotation (90 degrees = facing +X)
    // Behind means opposite of facing direction
    const rotationRadians = THREE.MathUtils.degToRad(90);
    const behindOffsetX = -Math.sin(rotationRadians) * cameraDistance;
    const behindOffsetZ = -Math.cos(rotationRadians) * cameraDistance;
    
    camera.position.set(
        characterStartX + behindOffsetX,
        characterStartY + cameraHeight,
        characterStartZ + behindOffsetZ
    );
    
    // Set initial camera target to look forward (in direction character is facing)
    orbitControls.target.set(characterStartX + 5, characterStartY + 1, characterStartZ);
    orbitControls.update();
    
    // Show welcome message when character loads
    showWelcomeMessage();
});


// CONTROL KEYS
const keysPressed = {  }
const keyDisplayQueue = new KeyDisplay();

// Debug display for character controls (hidden for production)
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
debugDiv.style.display = 'none'; // Hidden for production
debugDiv.innerHTML = 'Character Controls Debug<br>Waiting for model to load...';
document.body.appendChild(debugDiv);
document.addEventListener('keydown', (event) => {
    keyDisplayQueue.down(event.key)
    
    // Handle E key for interaction (toggle open/close) or welcome message
    if (event.key.toLowerCase() === 'e') {
        if (welcomeMessageVisible) {
            hideWelcomeMessage();
            return;
        }
        if (messageVisible) {
            hideInteractionMessage();
        } else if (currentInteractableObject) {
            showInteractionMessage(currentInteractableObject);
        }
        return;
    }
    
    // Handle ESC key to close messages
    if (event.key === 'Escape') {
        if (welcomeMessageVisible) {
            hideWelcomeMessage();
        } else {
            hideInteractionMessage();
        }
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
// Array to store robot animation actions (original and idle)
const robotAnimationActions = []; // Each entry: { original: action, idle: action, current: 'original'|'idle' }

const clock = new THREE.Clock();
// ANIMATE
function animate() {
    let mixerUpdateDelta = clock.getDelta();
    if (characterControls) {
        // Check if character is near any interactable object
        const nearInteractable = isNearInteractable(characterControls.model.position);
        isCharacterNearInteractable = nearInteractable; // Store for jump prevention
        characterControls.update(mixerUpdateDelta, keysPressed, nearInteractable);
        
        // Update debug display with character position and rotation (hidden for production)
        // Uncomment below to show debug info
        /*
        const pos = characterControls.model.position;
        const rotationY = THREE.MathUtils.radToDeg(characterControls.model.rotation.y);
        debugDiv.innerHTML = `Character Position:<br>X: ${pos.x.toFixed(2)}<br>Y: ${pos.y.toFixed(2)}<br>Z: ${pos.z.toFixed(2)}<br>Rotation Y: ${rotationY.toFixed(2)}°`;
        */
    }
    
    // Update robot animations
    robotMixers.forEach(mixer => {
        mixer.update(mixerUpdateDelta);
    });
    
    // Make robots look at character with smooth interpolation (Y-axis rotation only)
    if (characterControls && robotModels.length > 0) {
        const characterPos = characterControls.model.position;
        robotModels.forEach((robotModel, index) => {
            // Skip robots 6 and 11 (always static)
            if (robotModel.userData.lookAtPlayer === false) {
                return;
            }
            
            // Get robot's world position (from parent group)
            const robotGroup = robotGroups[index];
            if (robotGroup) {
                const robotWorldPos = new THREE.Vector3();
                robotGroup.getWorldPosition(robotWorldPos);
                
                // Calculate distance to player
                const distance = characterPos.distanceTo(robotWorldPos);
                
                // Determine target rotation based on proximity
                let targetAngle;
                if (distance <= PROXIMITY_THRESHOLD) {
                    // Within interact distance - look at player
                    const direction = new THREE.Vector3();
                    direction.subVectors(characterPos, robotWorldPos);
                    direction.y = 0; // Only horizontal rotation, ignore vertical difference
                    direction.normalize();
                    targetAngle = Math.atan2(direction.x, direction.z);
                } else {
                    // Outside interact distance - use static rotation
                    targetAngle = robotModel.userData.staticRotation;
                }
                
                // Smooth interpolation with angle wrapping
                const currentAngle = robotModel.rotation.y;
                // Normalize angles to [-PI, PI] range
                let normalizedCurrent = ((currentAngle % (2 * Math.PI)) + (2 * Math.PI)) % (2 * Math.PI);
                if (normalizedCurrent > Math.PI) {
                    normalizedCurrent -= 2 * Math.PI;
                }
                let normalizedTarget = ((targetAngle % (2 * Math.PI)) + (2 * Math.PI)) % (2 * Math.PI);
                if (normalizedTarget > Math.PI) {
                    normalizedTarget -= 2 * Math.PI;
                }
                
                // Find shortest path (handle wrapping)
                let angleDiff = normalizedTarget - normalizedCurrent;
                if (angleDiff > Math.PI) {
                    angleDiff -= 2 * Math.PI;
                } else if (angleDiff < -Math.PI) {
                    angleDiff += 2 * Math.PI;
                }
                
                // Interpolate smoothly
                const rotationDelta = ROTATION_SPEED * mixerUpdateDelta;
                if (Math.abs(angleDiff) < rotationDelta) {
                    // Close enough, snap to target
                    robotModel.rotation.y = normalizedTarget;
                } else {
                    // Interpolate towards target
                    robotModel.rotation.y = currentAngle + (angleDiff > 0 ? rotationDelta : -rotationDelta);
                }
            }
        });
    }
    
    // Update robot animations based on player proximity (for robots 1-5, 7-10)
    if (characterControls && robotAnimationActions.length > 0) {
        const characterPos = characterControls.model.position;
        robotAnimationActions.forEach((animActions, index) => {
            // Skip robots 6 and 11 (they don't switch animations)
            if (animActions.idle === null || robotModels[index].userData.lookAtPlayer === false) {
                return;
            }
            
            const robotGroup = robotGroups[index];
            if (robotGroup) {
                const robotWorldPos = new THREE.Vector3();
                robotGroup.getWorldPosition(robotWorldPos);
                
                // Calculate distance to player
                const distance = characterPos.distanceTo(robotWorldPos);
                
                // Switch to idle if within interact distance, otherwise use original
                if (distance <= PROXIMITY_THRESHOLD) {
                    // Switch to idle animation
                    if (animActions.current !== 'idle' && animActions.idle) {
                        animActions.original.fadeOut(0.2);
                        animActions.idle.reset().fadeIn(0.2).play();
                        animActions.current = 'idle';
                    }
                } else {
                    // Switch back to original animation
                    if (animActions.current !== 'original' && animActions.original) {
                        animActions.idle.fadeOut(0.2);
                        animActions.original.reset().fadeIn(0.2).play();
                        animActions.current = 'original';
                    }
                }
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
    const placeholder = textureLoader.load(`${import.meta.env.BASE_URL}textures/placeholder/placeholder.png`);
    const sandBaseColor = textureLoader.load(`${import.meta.env.BASE_URL}textures/sand/Sand 002_COLOR.jpg`);
    const sandNormalMap = textureLoader.load(`${import.meta.env.BASE_URL}textures/sand/Sand 002_NRM.jpg`);
    const sandHeightMap = textureLoader.load(`${import.meta.env.BASE_URL}textures/sand/Sand 002_DISP.jpg`);
    const sandAmbientOcclusion = textureLoader.load(`${import.meta.env.BASE_URL}textures/sand/Sand 002_OCC.jpg`);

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

    const solidMaterial = new THREE.MeshStandardMaterial({ color: 0x000000 });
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
        const chunkPath = `${import.meta.env.BASE_URL}Environment/Chunks/${chunkFile}`;
        console.log(`Loading chunk from: ${chunkPath}`);
        gltfLoader.load(chunkPath, function(gltf) {
            console.log(`${chunkFile} loaded`);
            const chunkModel = gltf.scene;
            
            // Apply configurable transform
            chunkModel.position.copy(ENVIRONMENT_POSITION);
            chunkModel.rotation.copy(ENVIRONMENT_ROTATION);
            chunkModel.scale.copy(ENVIRONMENT_SCALE);
            
            // Enable shadows and store meshes for collision
            chunkModel.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = false; // Disabled for performance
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

// ROBOTS
// Function to load a robot at a specific position and rotation
// animationType: 'wave', 'dance', 'punch', 'idle', 'thumbsup', or 'no'
// lightIntensity: optional, defaults to 5 (set to 0 or false to disable light)
// lookAtPlayer: optional, defaults to true
// message: optional custom message, otherwise auto-generated
function loadRobot(x, y, z, rotationYDegrees, animationType = 'wave', lightIntensity = 5, lookAtPlayer = true, message = null) {
    const gltfLoader = new GLTFLoader();
    const robotPath = `${import.meta.env.BASE_URL}models/Robot.glb`;
    console.log(`Loading robot from: ${robotPath}`);
    gltfLoader.load(robotPath, function(gltf) {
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
        
        // Add robot to the group
        robotGroup.add(robotModel);
        
        // Create a point light hovering above the robot (if enabled)
        if (lightIntensity && lightIntensity > 0) {
            const pointLight = new THREE.PointLight(0xffffff, lightIntensity, 50); // Intensity can be customized
            pointLight.position.set(0, 1.5, 0); // Hovering 1.5 units above robot (relative to group)
            pointLight.castShadow = false; // Shadows disabled for better performance
            robotGroup.add(pointLight);
        }
        
        scene.add(robotGroup);
        
        // Store robot group reference for interactability
        robotGroups.push(robotGroup);
        
        // Temporary numerical identifier for development purposes (hidden for production)
        // Uncomment below to show debug numbers
        /*
        const robotIndex = robotGroups.length - 1; // Get index after pushing (0-based)
        
        // Create canvas texture with number
        const canvas = document.createElement('canvas');
        canvas.width = 128;
        canvas.height = 128;
        const context = canvas.getContext('2d');
        context.fillStyle = 'rgba(255, 255, 0, 0.9)'; // Yellow background
        context.fillRect(0, 0, 128, 128);
        context.fillStyle = 'black';
        context.font = 'bold 80px Arial';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText((robotIndex + 1).toString(), 64, 64); // Display 1-based index
        
        const texture = new THREE.CanvasTexture(canvas);
        const spriteMaterial = new THREE.SpriteMaterial({ 
            map: texture,
            transparent: true,
            opacity: 0.9
        });
        const identifier = new THREE.Sprite(spriteMaterial);
        identifier.scale.set(1, 1, 1); // Adjust size as needed
        identifier.position.set(0, 2, 0); // Above robot, below light
        robotGroup.add(identifier);
        */
        
        // Store robot model reference for rotation updates (to face character)
        robotModels.push(robotModel);
        
        // Store flag indicating if this robot should look at player
        robotModel.userData.lookAtPlayer = lookAtPlayer;
        
        // Store static rotation in radians for interpolation
        const staticRotationRadians = THREE.MathUtils.degToRad(rotationYDegrees);
        robotModel.userData.staticRotation = staticRotationRadians;
        
        // Set initial rotation for robots that don't look at player
        if (!lookAtPlayer) {
            robotModel.rotation.y = staticRotationRadians;
        }
        
        // Mark robot as interactable
        robotGroup.userData.interactable = true;
        // Use custom message if provided, otherwise generate default
        if (message !== null) {
            robotGroup.userData.message = message;
        } else {
            const animationLabel = animationType === 'dance' ? 'dancing' : 
                                   animationType === 'punch' ? 'punching' : 
                                   animationType === 'idle' ? 'idle' :
                                   animationType === 'thumbsup' ? 'thumbs up' :
                                   animationType === 'no' ? 'no' : 'waving';
            robotGroup.userData.message = `Hello! I'm a ${animationLabel} robot. Nice to meet you!`;
        }
        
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
        } else if (animationType === 'punch') {
            // Try to find punch animation (exact match first, then partial)
            selectedAnimation = gltfAnimations.find(a => 
                a.name === 'RobotArmature|Robot_Punch' || 
                a.name.toLowerCase().includes('punch')
            );
        } else if (animationType === 'idle') {
            // Try to find idle animation (exact match first, then partial)
            selectedAnimation = gltfAnimations.find(a => 
                a.name === 'RobotArmature|Robot_Idle' || 
                a.name.toLowerCase().includes('idle')
            );
        } else if (animationType === 'thumbsup') {
            // Try to find thumbs up animation
            selectedAnimation = gltfAnimations.find(a => 
                a.name === 'RobotArmature|Robot_ThumbsUp' || 
                a.name.toLowerCase().includes('thumbsup') ||
                a.name.toLowerCase().includes('thumbs_up')
            );
        } else if (animationType === 'no') {
            // Try to find no animation
            selectedAnimation = gltfAnimations.find(a => 
                a.name === 'RobotArmature|Robot_No' || 
                a.name.toLowerCase().includes('no')
            );
        } else {
            // Try to find waving animation (default)
            selectedAnimation = gltfAnimations.find(a => 
                a.name.toLowerCase().includes('wave') || 
                a.name.toLowerCase().includes('waving')
            );
        }
        
        // Find idle animation
        const idleAnimation = gltfAnimations.find(a => a.name === 'RobotArmature|Robot_Idle');
        
        // Store animation actions (for robots 1-5, 7-10, we'll switch between original and idle)
        let originalAction = null;
        let idleAction = null;
        
        if (selectedAnimation) {
            originalAction = mixer.clipAction(selectedAnimation);
            originalAction.play();
            if (robotMixers.length === 1) {
                console.log(`Playing ${animationType} animation: ${selectedAnimation.name}`);
            }
        }
        
        if (idleAnimation) {
            idleAction = mixer.clipAction(idleAnimation);
            // Don't play idle yet - we'll switch to it when player is in range
            // For robots 6 and 11, idleAction might not be needed, but we'll store it anyway
        }
        
        // Store animation actions for robots that can switch animations (exclude 6 and 11)
        if (lookAtPlayer !== false) {
            // Robots 1-5, 7-10: store both actions for switching
            robotAnimationActions.push({
                original: originalAction,
                idle: idleAction,
                current: 'original'
            });
        } else {
            // Robots 6 and 11: just store original (they don't switch)
            robotAnimationActions.push({
                original: originalAction,
                idle: null,
                current: 'original'
            });
        }
        
        // Rotation will be set dynamically in animate() loop to face character
        // No fixed rotation needed
        
    }, undefined, function(error) {
        console.error('Error loading robot:', error);
    });
}

// Load waving robots at specified positions
const robotPositions = [
    { // Robot 1: Room1 leftside
        x: 16.4, z: 27.53, rotation: 156,
        animationType: 'wave',
        message: "Don't worry about these .pngs, they're just extras that haven't been placed on the actual site yet. They're meant to show Nick's team's progress. He joined the project at its birth, and eventually became the environment design team lead through initiative and leadership! We're still working out how to hype all this stuff up without sounding like a braggart..."
    },
    { // Robot 2: Room1 rightside
        x: 12.03, z: 23.34, rotation: 45,
        animationType: 'thumbsup',
        message: "It's always nice to see something reach its final product stage."
    },
    { // Robot 3: dead end 2
        x: 10.5, z: 10, rotation: 70, lightIntensity: 2.5,
        animationType: 'no',
        message: "Ow... felt like an earthquake... ah, a new helper! Maybe you'll actually stick around, the last one just disappeared when things got fixed..."
    },
    { // Robot 4: room2 rightside
        x: 29.23, z: 52.79, rotation: 159,
        animationType: 'idle',
        message: "VGDev at Georgia Tech has been a big part of this guy's game development journey. Working with and onboarding onto teams has really helped him learn useful things!"
    },
    { // Robot 5: Room2 leftside
        x: 31.24, z: 57.33, rotation: 194,
        animationType: 'dance',
        message: "This guy worked on all sorts of parts of teams, including modeling, designing, and programming! Though I personally wish he did animation. Our free asset pack only came with so many animations..."
    },
    { // Robot 6: dead end 3
        x: 34.55, z: 69.22, rotation: 267, lookAtPlayer: false,
        animationType: 'dance',
        message: "Ha! No one's got moves like this tin can- AH! SHshsh... don't tell the others i'm here! Otherwise they'd want to dance too, and then no one would maintain the website!"
    },
    { // Robot 7: Room3 rightside
        x: 21.51, z: 72.72, rotation: 72,
        animationType: 'idle',
        message: "Nick worked on personal projects as well. Here, he did scripting, narrative and dialogue, and quest design. We've been looking for somewhere to put his quest sequences, but there just isn't a neat way of doing it..."
    },
    { // Robot 8: room3 leftside
        x: 20.03, z: 77.02, rotation: 135,
        animationType: 'dance',
        message: "We're supposed to put this game jam work up there too. People love pictures of code!"
    },
    { // Robot 9: Room 4 leftside
        x: 5.94, z: 78.78, rotation: 189,
        animationType: 'idle',
        message: "This guy really enjoyed playing with cardboard, but so do a lot of other people... a classic case of mass mania!"
    },
    { // Robot 10: Endguy
        x: 0.95, z: 73.66, rotation: 98,
        animationType: 'wave',
        message: "AHA! It should work now... but... I'd rather not be the one to test it... HEY! You! Come here and push this button for me. I'm the only one who does anything around here, these guys couldn't afford for me to get blown to bits by some bad code. Not to imply that would happen of course..."
    },
    { // Robot 11: punchingrobot
        x: 26.29, z: 41.18, rotation: 0, lookAtPlayer: false, lightIntensity: 0,
        animationType: 'punch',
        message: "Another break in the site! Surely this is my chance to break out!"
    }
];

// Load robots with custom configurations
robotPositions.forEach((pos, index) => {
    // Use specified animationType or default based on index
    const animationType = pos.animationType || (index < robotPositions.length / 2 ? 'wave' : 'dance');
    const lightIntensity = pos.lightIntensity !== undefined ? pos.lightIntensity : 5;
    const lookAtPlayer = pos.lookAtPlayer !== undefined ? pos.lookAtPlayer : true;
    const message = pos.message !== undefined ? pos.message : null;
    loadRobot(pos.x, CHARACTER_Y_OFFSET, pos.z, pos.rotation, animationType, lightIntensity, lookAtPlayer, message);
});

// PROXIMITY ICON SYSTEM
const interactableObjects = [];
const proximityIcons = [];
let proximityIconTexture = null; // Store texture when loaded

// Load icon texture and setup proximity icons
if (ENABLE_PROXIMITY_ICONS) {
    const textureLoader = new THREE.TextureLoader();
    textureLoader.load(`${import.meta.env.BASE_URL}EtoInteract.png`, (texture) => {
        // Store texture for robots that load later
        proximityIconTexture = texture;
        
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
let welcomeMessageVisible = false;

// Show interaction message
function showInteractionMessage(object) {
    const message = object.userData.message || "No message set for this object.";
    const messageText = document.getElementById('message-text');
    const messageDiv = document.getElementById('interaction-message');
    const messageContent = messageDiv ? messageDiv.querySelector('.message-content') : null;
    
    if (messageText && messageDiv) {
        messageText.textContent = message;
        
        // Check if this is Robot 10 (index 9 in robotGroups array)
        const robotIndex = robotGroups.indexOf(object);
        const isRobot10 = robotIndex === 9; // Robot 10 is at index 9
        
        // Remove any existing back button
        const existingButton = messageContent ? messageContent.querySelector('.back-to-site-button') : null;
        if (existingButton) {
            existingButton.remove();
        }
        
        // Add back button for Robot 10
        if (isRobot10 && messageContent) {
            const backButton = document.createElement('button');
            backButton.className = 'back-to-site-button';
            backButton.textContent = 'Button';
            backButton.onclick = () => {
                window.location.href = `${import.meta.env.BASE_URL}index.html`;
            };
            messageContent.appendChild(backButton);
        }
        
        messageDiv.classList.remove('hidden');
        messageDiv.classList.add('visible');
        messageVisible = true;
    }
}

// Hide interaction message
function hideInteractionMessage() {
    const messageDiv = document.getElementById('interaction-message');
    if (messageDiv) {
        // Remove any back button before hiding
        const messageContent = messageDiv.querySelector('.message-content');
        if (messageContent) {
            const existingButton = messageContent.querySelector('.back-to-site-button');
            if (existingButton) {
                existingButton.remove();
            }
        }
        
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

// WELCOME MESSAGE SYSTEM
// Show welcome message
function showWelcomeMessage() {
    const welcomeDiv = document.getElementById('welcome-message');
    if (welcomeDiv) {
        welcomeDiv.classList.remove('hidden');
        welcomeDiv.classList.add('visible');
        welcomeMessageVisible = true;
    }
}

// Hide welcome message
function hideWelcomeMessage() {
    const welcomeDiv = document.getElementById('welcome-message');
    if (welcomeDiv) {
        welcomeDiv.classList.remove('visible');
        welcomeDiv.classList.add('hidden');
        welcomeMessageVisible = false;
    }
}