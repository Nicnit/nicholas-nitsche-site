// ============================================================================
// CHARACTER CONTROLS CONFIGURATION
// ============================================================================
// This file contains all the configuration for character controls.
// To switch models, simply change CHARACTER_MODEL_FILE below.
// The animations will automatically update based on the model file name.

export const W = 'w'
export const A = 'a'
export const S = 's'
export const D = 'd'
export const SHIFT = 'shift'
export const ARROW_UP = 'arrowup'
export const ARROW_LEFT = 'arrowleft'
export const ARROW_DOWN = 'arrowdown'
export const ARROW_RIGHT = 'arrowright'
export const DIRECTIONS = [W, A, S, D, ARROW_UP, ARROW_LEFT, ARROW_DOWN, ARROW_RIGHT]

// Model file constant - change this to load a different GLB model
// Make sure the file exists in the /public/models/ directory
// The animations will automatically update based on the model file name
export const CHARACTER_MODEL_FILE = 'Robot.glb'  // Options: 'Soldier.glb', 'Robot.glb', or any other GLB file

// Character rotation offset - DEPRECATED: Use MODEL_ROTATION_OFFSET instead
// This is kept for backward compatibility but is now automatically determined
export const CHARACTER_ROTATION_OFFSET = Math.PI  // Math.PI = 180 degrees, Math.PI/2 = 90 degrees, 0 = no offset

// Model orientation mappings - some models face -Z instead of +Z by default
const MODEL_ORIENTATION_MAPPINGS = {
    'Soldier.glb': false,  // Soldier faces +Z direction (correct)
    'Robot.glb': true     // Robot faces -Z direction (needs 180° rotation)
}

// Jump animation freeze frame times (in seconds) - which frame to hold during jump
const JUMP_FREEZE_FRAME_MAPPINGS = {
    'Soldier.glb': 1,  // Mid-jump frame for Soldier
    'Robot.glb': 0.39    // Mid-jump frame for Robot
}

// Character scale factor - adjust this to make the character bigger or smaller
export const CHARACTER_SCALE = (CHARACTER_MODEL_FILE == 'Robot.glb') ? 0.2 : 1

// Function to get rotation offset based on model file
function getRotationOffsetForModel(modelFile) {
    const needsRotation = MODEL_ORIENTATION_MAPPINGS[modelFile];
    if (needsRotation === undefined) {
        console.warn(`No orientation mapping found for model: ${modelFile}. Assuming correct orientation.`);
        return 0; // No rotation needed
    }
    return needsRotation ? 0 : Math.PI; // 180° rotation if model faces -Z, 0° if +Z
}

// Function to get jump freeze frame time based on model file
function getJumpFreezeFrameForModel(modelFile) {
    const freezeTime = JUMP_FREEZE_FRAME_MAPPINGS[modelFile];
    if (freezeTime === undefined) {
        console.warn(`No jump freeze frame mapping found for model: ${modelFile}. Using default 0.3s.`);
        return 0.3; // Default freeze frame time
    }
    return freezeTime;
}

// Export the rotation offset for the current model
export const MODEL_ROTATION_OFFSET = getRotationOffsetForModel(CHARACTER_MODEL_FILE);

// Export the jump freeze frame time for the current model
export const MODEL_JUMP_FREEZE_FRAME = getJumpFreezeFrameForModel(CHARACTER_MODEL_FILE);

// Animation mappings for different models
const ANIMATION_MAPPINGS = {
    'Soldier.glb': {
        IDLE: 'Idle',
        WALK: 'Walk',
        RUN: 'Run',
        JUMP: 'Jump'
    },
    'Robot.glb': {
        IDLE: 'RobotArmature|Robot_Idle',
        WALK: 'RobotArmature|Robot_Walking',
        RUN: 'RobotArmature|Robot_Running',
        JUMP: 'RobotArmature|Robot_Jump'
    }
    // Add more models here as needed
    // 'YourModel.glb': {
    //     IDLE: 'YourIdleAnimation',
    //     WALK: 'YourWalkAnimation',
    //     RUN: 'YourRunAnimation',
    //     JUMP: 'YourJumpAnimation'
    // }
}

// Function to get animations based on the current model file
function getAnimationsForModel(modelFile) {
    const animations = ANIMATION_MAPPINGS[modelFile];
    if (!animations) {
        console.warn(`No animation mapping found for model: ${modelFile}. Using default Soldier animations.`);
        return ANIMATION_MAPPINGS['Soldier.glb'];
    }
    return animations;
}

// Export the animations for the current model
export const ANIMATIONS = getAnimationsForModel(CHARACTER_MODEL_FILE);

// Helper function to add a new model's animation mapping
// Usage: addModelAnimations('MyModel.glb', { IDLE: 'MyIdle', WALK: 'MyWalk', RUN: 'MyRun' })
export function addModelAnimations(modelFile, animations) {
    ANIMATION_MAPPINGS[modelFile] = animations;
    console.log(`Added animation mapping for ${modelFile}:`, animations);
}

// Helper function to add a new model's orientation mapping
// Usage: addModelOrientation('MyModel.glb', true) // true = faces -Z, false = faces +Z
export function addModelOrientation(modelFile, facesNegativeZ) {
    MODEL_ORIENTATION_MAPPINGS[modelFile] = facesNegativeZ;
    console.log(`Added orientation mapping for ${modelFile}: faces ${facesNegativeZ ? '-Z' : '+Z'} direction`);
}

// KeyDisplay - Debug UI for showing key states (hidden by default)
const SHOW_KEY_DISPLAY = false  // Set to true to show WASD key indicators

export class KeyDisplay {

    constructor() {
        this.map = new Map()

        const w = document.createElement("div")
        const a = document.createElement("div")
        const s = document.createElement("div")
        const d = document.createElement("div")
        const shift = document.createElement("div")

        this.map.set(W, w)
        this.map.set(A, a)
        this.map.set(S, s)
        this.map.set(D, d)
        this.map.set(SHIFT, shift)

        this.map.forEach( (v, k) => {
            v.style.color = 'blue'
            v.style.fontSize = '50px'
            v.style.fontWeight = '800'
            v.style.position = 'absolute'
            v.style.display = SHOW_KEY_DISPLAY ? 'block' : 'none'  // Hidden by default
            v.textContent = k
        })

        this.updatePosition()

        this.map.forEach( (v, _) => {
            document.body.append(v)
        })
    }

    updatePosition() {
        this.map.get(W).style.top = `${window.innerHeight - 150}px`
        this.map.get(A).style.top = `${window.innerHeight - 100}px`
        this.map.get(S).style.top = `${window.innerHeight - 100}px`
        this.map.get(D).style.top = `${window.innerHeight - 100}px`
        this.map.get(SHIFT).style.top = `${window.innerHeight - 100}px`

        this.map.get(W).style.left = `${300}px`
        this.map.get(A).style.left = `${200}px`
        this.map.get(S).style.left = `${300}px`
        this.map.get(D).style.left = `${400}px`
        this.map.get(SHIFT).style.left = `${50}px`
    }

    down (key) {
        if (this.map.get(key.toLowerCase())) {
            this.map.get(key.toLowerCase()).style.color = 'red'
        }
    }

    up (key) {
        if (this.map.get(key.toLowerCase())) {
            this.map.get(key.toLowerCase()).style.color = 'blue'
        }
    }
}
