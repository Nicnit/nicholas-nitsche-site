import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls'
import { A, D, DIRECTIONS, S, W, ANIMATIONS, MODEL_ROTATION_OFFSET, ENABLE_RUNNING } from './utils.js'

export class CharacterControls {

    constructor(model, mixer, animationsMap, orbitControl, camera, currentAction, jumpHeight = 2.5, jumpDuration = 0.6, jumpFreezeFrame = 0.3) {
        this.model = model
        this.mixer = mixer
        this.animationsMap = animationsMap
        this.orbitControl = orbitControl
        this.camera = camera

        // state
        this.toggleRun = true
        this.currentAction = currentAction
        
        // temporary data
        this.walkDirection = new THREE.Vector3()
        this.rotateAngle = new THREE.Vector3(0, 1, 0)
        this.rotateQuarternion = new THREE.Quaternion()
        this.cameraTarget = new THREE.Vector3()
        
        // Model orientation offset - automatically determined based on model file
        this.modelRotationOffset = MODEL_ROTATION_OFFSET
        
        // constants
        this.fadeDuration = 0.2
        this.runVelocity = 5
        this.walkVelocity = 2
        
        // Jump state and constants
        this.isJumping = false
        this.jumpVelocity = 0
        this.groundLevel = 0  // Store initial Y position as ground
        this.jumpHeight = jumpHeight
        this.jumpDuration = jumpDuration
        this.jumpFreezeFrame = jumpFreezeFrame  // Model-specific freeze frame time
        // Calculate physics constants for retro jump feel
        this.gravity = (8 * jumpHeight) / (jumpDuration * jumpDuration)
        this.initialJumpVelocity = (4 * jumpHeight) / (jumpDuration / 2)

        // Debug: log available animations
        console.log('=== CHARACTER CONTROLS DEBUG ===')
        console.log('Available animations:', Array.from(this.animationsMap.keys()))
        console.log('Requested initial animation:', currentAction)
        console.log('Animation mapping:', this.animationsMap)
        
        // Update debug display
        const debugDiv = document.querySelector('div[style*="monospace"]');
        if (debugDiv) {
            debugDiv.innerHTML = `
                <strong>Character Controls Debug</strong><br>
                Available: ${Array.from(this.animationsMap.keys()).join(', ')}<br>
                Requested: ${currentAction}<br>
                Model: ${this.model.name || 'Unnamed'}
            `;
        }
        
        // Safety check: only play if the animation exists
        const initialAnimation = this.animationsMap.get(currentAction)
        if (initialAnimation) {
            initialAnimation.play()
        } else {
            console.warn(`Initial animation '${currentAction}' not found. Available animations:`, Array.from(this.animationsMap.keys()))
            // Fallback: play the first available animation
            const firstAnimation = this.animationsMap.values().next().value
            if (firstAnimation) {
                firstAnimation.play()
                this.currentAction = Array.from(this.animationsMap.keys())[0]
                console.log(`Playing fallback animation: ${this.currentAction}`)
            }
        }
        this.updateCameraTarget(0,0)
    }

    switchRunToggle() {
        this.toggleRun = !this.toggleRun
    }
    
    startJump() {
        // Only allow jump if on ground
        if (!this.isJumping) {
            this.isJumping = true
            this.jumpVelocity = this.initialJumpVelocity
            this.groundLevel = this.model.position.y
            
            // Play jump animation and freeze it at a specific frame
            const jumpAction = this.animationsMap.get(ANIMATIONS.JUMP)
            const currentAnim = this.animationsMap.get(this.currentAction)
            if (jumpAction && currentAnim) {
                // Stop current animation immediately and set its weight to 0
                currentAnim.stop()
                currentAnim.weight = 0
                
                // Start jump animation with full weight immediately
                jumpAction.reset()
                jumpAction.weight = 1
                jumpAction.play()
                
                // Set to freeze frame
                jumpAction.time = this.jumpFreezeFrame
                
                // Force mixer to update with the new pose immediately
                this.mixer.update(0)
                
                // Now pause the animation so it stays frozen
                jumpAction.paused = true
                
                this.currentAction = ANIMATIONS.JUMP
            }
        }
    }

    // Called each frame to update next state, movement, animations, etc.
    // Updated in animate() in main.js
    update(delta, keysPressed, nearInteractable = false) {
        const directionPressed = DIRECTIONS.some(key => keysPressed[key] == true)

        // Determine animation based on state and proximity
        var play = '';
        if (nearInteractable) {
            // When near interactable: ONLY walk or idle (no jumping, no running)
            if (directionPressed) {
                play = ANIMATIONS.WALK
            } else {
                play = ANIMATIONS.IDLE
            }
        } else {
            // When NOT near interactable: normal behavior (run/jump/idle)
            if (this.isJumping) {
                play = ANIMATIONS.JUMP
            } else if (directionPressed) {
                play = ANIMATIONS.RUN
            } else {
                play = ANIMATIONS.IDLE
            }
        }

        // Debug: log key presses and animation decisions
        if (directionPressed) {
            console.log('Keys pressed:', Object.keys(keysPressed).filter(k => keysPressed[k]))
            console.log('Direction pressed:', directionPressed)
            console.log('Toggle run:', this.toggleRun)
            console.log('Selected animation:', play)
            console.log('Current action:', this.currentAction)
            
            // Update debug display
            const debugDiv = document.querySelector('div[style*="monospace"]');
            if (debugDiv) {
                debugDiv.innerHTML = `
                    <strong>Character Controls Debug</strong><br>
                    Keys: ${Object.keys(keysPressed).filter(k => keysPressed[k]).join(', ')}<br>
                    Animation: ${play} (${this.currentAction})<br>
                    Run Mode: ${this.toggleRun ? 'ON' : 'OFF'}<br>
                    Jumping: ${this.isJumping ? 'YES' : 'NO'}
                `;
            }
        }

        if (this.currentAction != play && !this.isJumping) {
            const toPlay = this.animationsMap.get(play)
            const current = this.animationsMap.get(this.currentAction)

            // Safety check: only proceed if both animations exist
            if (toPlay && current) {
                current.fadeOut(this.fadeDuration)
                toPlay.reset().fadeIn(this.fadeDuration).play();
                this.currentAction = play
            } else {
                console.warn(`Animation not found: ${play} or ${this.currentAction}. Available animations:`, Array.from(this.animationsMap.keys()))
            }
        }

        // Only update mixer if not in frozen jump state
        if (!this.isJumping) {
            this.mixer.update(delta)
        }

        // Handle jump physics
        if (this.isJumping) {
            // Apply gravity
            this.jumpVelocity -= this.gravity * delta
            this.model.position.y += this.jumpVelocity * delta
            
            // Check for landing
            if (this.model.position.y <= this.groundLevel) {
                this.model.position.y = this.groundLevel
                this.isJumping = false
                this.jumpVelocity = 0
                
                // Unpause and stop the jump animation
                const jumpAction = this.animationsMap.get(ANIMATIONS.JUMP)
                if (jumpAction) {
                    jumpAction.paused = false
                    jumpAction.stop()
                    jumpAction.weight = 0
                }
                
                // Return to appropriate animation based on movement
                if (directionPressed) {
                    // Use RUN instead of WALK by default
                    play = ANIMATIONS.RUN
                } else {
                    play = ANIMATIONS.IDLE
                }
                
                const toPlay = this.animationsMap.get(play)
                if (toPlay) {
                    toPlay.reset()
                    toPlay.weight = 1
                    toPlay.fadeIn(this.fadeDuration)
                    toPlay.play()
                    this.currentAction = play
                }
            }
        }

        if (this.currentAction == ANIMATIONS.RUN || this.currentAction == ANIMATIONS.WALK || this.isJumping) {
            // Calculate movement direction based on key presses
            var directionOffset = this.directionOffset(keysPressed)
            
            // Get camera's forward direction (what the camera is looking at)
            this.camera.getWorldDirection(this.walkDirection)
            this.walkDirection.y = 0 // Remove vertical component
            this.walkDirection.normalize()
            
            // Apply the key-based direction offset to camera direction
            this.walkDirection.applyAxisAngle(this.rotateAngle, directionOffset)
            
            // Calculate the target rotation angle based on movement direction
            var targetAngle = Math.atan2(this.walkDirection.x, this.walkDirection.z) + this.modelRotationOffset
            
            // Rotate model to face movement direction instantly
            this.rotateQuarternion.setFromAxisAngle(this.rotateAngle, targetAngle)
            this.model.quaternion.copy(this.rotateQuarternion)

            // run/walk velocity (can move while jumping)
            // Use walk velocity when near interactables, otherwise run velocity
            const velocity = nearInteractable ? this.walkVelocity : this.runVelocity

            // move model & camera
            const moveX = this.walkDirection.x * velocity * delta
            const moveZ = this.walkDirection.z * velocity * delta
            this.model.position.x += moveX
            this.model.position.z += moveZ
            this.updateCameraTarget(moveX, moveZ)
        }
    }

    updateCameraTarget(moveX, moveZ) {
        // move camera
        this.camera.position.x += moveX
        this.camera.position.z += moveZ

        // update camera target
        this.cameraTarget.x = this.model.position.x
        this.cameraTarget.y = this.model.position.y + 1
        this.cameraTarget.z = this.model.position.z
        this.orbitControl.target = this.cameraTarget
    }

    directionOffset(keysPressed) {
        var directionOffset = 0 // w

        if (keysPressed[W]) {
            if (keysPressed[A]) {
                directionOffset = Math.PI / 4 // w+a
            } else if (keysPressed[D]) {
                directionOffset = - Math.PI / 4 // w+d
            }
        } else if (keysPressed[S]) {
            if (keysPressed[A]) {
                directionOffset = Math.PI / 4 + Math.PI / 2 // s+a
            } else if (keysPressed[D]) {
                directionOffset = -Math.PI / 4 - Math.PI / 2 // s+d
            } else {
                directionOffset = Math.PI // s
            }
        } else if (keysPressed[A]) {
            directionOffset = Math.PI / 2 // a
        } else if (keysPressed[D]) {
            directionOffset = - Math.PI / 2 // d
        }

        return directionOffset
    }
}
