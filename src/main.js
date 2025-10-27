import './style.css'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { CharacterControls } from './characterControls.js'
import { KeyDisplay, ANIMATIONS, CHARACTER_MODEL_FILE, CHARACTER_SCALE } from './utils.js'

// SCENE
const scene = new THREE.Scene()
scene.background = new THREE.Color(0xa8def0)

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

// FLOOR
generateFloor()

// MODEL WITH ANIMATIONS
var characterControls
new GLTFLoader().load(`/models/${CHARACTER_MODEL_FILE}`, function (gltf) {
    const model = gltf.scene;
    
    // Scale down the character model (adjust the scale factor as needed)
    model.scale.set(CHARACTER_SCALE, CHARACTER_SCALE, CHARACTER_SCALE);
    
    model.traverse(function (object) {
        if (object.isMesh) {
            object.castShadow = true;
            // Ensure geometry has proper normals for solidify effect
            object.geometry.computeVertexNormals();
            solidify(object, 2);
        }
    });
    scene.add(model);

    const gltfAnimations = gltf.animations;
    const mixer = new THREE.AnimationMixer(model);
    const animationsMap = new Map()
    gltfAnimations.filter(a => a.name != 'TPose').forEach((a) => {
        animationsMap.set(a.name, mixer.clipAction(a))
    })

    characterControls = new CharacterControls(model, mixer, animationsMap, orbitControls, camera, ANIMATIONS.IDLE)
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
    if (event.shiftKey && characterControls) {
        characterControls.switchRunToggle()
    } else {
        keysPressed[event.key.toLowerCase()] = true
    }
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
        characterControls.update(mixerUpdateDelta, keysPressed);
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

// SHADER (yt1 shader)
// Call on mesh to solidify
const solidify = (mesh, thickness = 0.02) => {
  // Ensure the mesh has proper normals
  if (!mesh.geometry.attributes.normal) {
    mesh.geometry.computeVertexNormals();
  }
  
  const THICKNESS = thickness;
  const geometry = mesh.geometry.clone(); // Clone to avoid modifying original
  const material = new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      void main() {
        vec3 newPosition = position + normal * ${THICKNESS};
        gl_Position = projectionMatrix * modelViewMatrix * vec4(newPosition, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      void main() {
        gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
      }
    `,
    side: THREE.BackSide
  })

  const outline = new THREE.Mesh(geometry, material)
  outline.position.copy(mesh.position)
  outline.rotation.copy(mesh.rotation)
  outline.quaternion.copy(mesh.quaternion)
  outline.scale.copy(mesh.scale)
  scene.add(outline)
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
scene.add(cube);

// Ensure cube has proper normals and solidify it
cube.geometry.computeVertexNormals();
solidify(cube, 0.1);