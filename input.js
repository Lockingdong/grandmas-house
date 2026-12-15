export class InputManager {
  constructor(action, look, active) {
    this.keys = new Set()
    this.runButton = document.querySelector('#run')
    this.runButton.onpointerdown = (e) => {
      if (!active() || this.runPointer != null) return
      this.runPointer = e.pointerId
      this.runButton.setPointerCapture(e.pointerId)
      this.runButton.setAttribute('aria-pressed', 'true')
    }
    this.runButton.onlostpointercapture = (e) => {
      if (e.pointerId === this.runPointer) this.resetRun()
    }
    this.touch = matchMedia('(pointer:coarse)').matches
    if (this.touch) document.body.classList.add('touch')
    this.clear()
    addEventListener('keydown', (e) => {
      if (e.repeat) return
      if (['KeyE', 'KeyF', 'KeyH', 'Escape', 'Enter'].includes(e.code)) {
        e.preventDefault()
        action(e.code)
      } else if (active()) this.keys.add(e.code)
    })
    addEventListener('keyup', (e) => this.keys.delete(e.code))
    addEventListener('blur', () => {
      this.clear()
      action('blur')
    })
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && active()) action('blur')
    })
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement) this.locked = true
      else if (this.locked) {
        this.locked = false
        if (active()) action('Escape')
      }
    })
    addEventListener('mousemove', (e) => {
      if (active() && document.pointerLockElement)
        look(e.movementX, e.movementY)
    })
    const stick = document.querySelector('#stick')
    for (let [id, key] of [
      ['help', 'KeyH'],
      ['use', 'KeyE'],
      ['flash', 'KeyF'],
      ['pause', 'Escape'],
    ]) {
      document.querySelector('#' + id).onpointerdown = (e) => {
        e.stopPropagation()
        action(key)
      }
    }
    addEventListener('pointerdown', (e) => {
      if (
        !active() ||
        document.pointerLockElement ||
        e.target.closest('button')
      )
        return
      if (stick.contains(e.target)) {
        this.joy = e.pointerId
        let r = stick.getBoundingClientRect()
        this.cx = r.x + r.width / 2
        this.cy = r.y + r.height / 2
        this.drag(e)
      } else {
        this.eye = e.pointerId
        this.x = e.clientX
        this.y = e.clientY
      }
    })
    addEventListener('pointermove', (e) => {
      if (!active() || document.pointerLockElement) return
      if (e.pointerId === this.joy) this.drag(e)
      if (e.pointerId === this.eye) {
        let k = e.pointerType === 'touch' ? 2 : 1
        look((e.clientX - this.x) * k, (e.clientY - this.y) * k)
        this.x = e.clientX
        this.y = e.clientY
      }
    })
    for (let name of ['pointerup', 'pointercancel'])
      addEventListener(name, (e) => {
        if (e.pointerId === this.runPointer) this.resetRun()
        if (e.pointerId === this.joy) this.resetJoy()
        if (e.pointerId === this.eye) this.eye = null
      })
  }
  get runHeld() {
    return this.keys.has('ShiftLeft') || this.runPointer != null
  }
  resetRun() {
    this.runPointer = null
    this.runButton.setAttribute('aria-pressed', 'false')
  }
  drag(e) {
    let x = e.clientX - this.cx,
      y = e.clientY - this.cy,
      l = Math.max(35, Math.hypot(x, y))
    this.strafe = x / l
    this.forward = -y / l
    document.querySelector('#stick i').style.transform =
      'translate(' + 35 * this.strafe + 'px,' + -35 * this.forward + 'px)'
  }
  resetJoy() {
    this.joy = null
    this.strafe = this.forward = 0
    document.querySelector('#stick i').style.transform = ''
  }
  clear() {
    this.eye = null
    this.resetRun()
    this.resetJoy()
    this.keys.clear()
  }
  capture() {
    if (!this.touch) document.body.requestPointerLock?.()?.catch(() => {})
    else if (!document.fullscreenElement)
      document.documentElement
        .requestFullscreen?.()
        ?.then(() => screen.orientation.lock?.('landscape'))
        .catch(() => {})
  }
  axes() {
    let k = (a) => Number(this.keys.has(a))
    return [
      this.strafe + k('KeyD') - k('KeyA'),
      this.forward + k('KeyW') - k('KeyS'),
      k('ArrowLeft') - k('ArrowRight'),
      k('ArrowUp') - k('ArrowDown'),
    ]
  }
}
