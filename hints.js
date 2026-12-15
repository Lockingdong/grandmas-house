export const hints = [
  '電視右邊的牆上，好像有個開關。',
  '大門旁的小桌上，放著一支手電筒。',
  '手電筒旁邊，好像留了一張便條。',
  '阿嬤以前總是在廚房準備油飯，去流理臺附近看看吧。',
  '小時候的音樂盒，應該還放在阿嬤房裡的梳妝台。',
  '抽屜裡有個熟悉的小木盒。',
  '最後一樣東西，是神明桌上的全家福。',
  '這裡不太對勁……打開手電筒，快回到客廳。',
  '走出鐵門，記得回頭把門鎖上。',
]
const locations = [
  '背對大門，走近客廳的電視。右手邊牆上，跟肩膀差不多高的地方就是開關。',
  '面向客廳的鐵門，左手邊有張小桌。走近低頭看看，手電筒就在桌上。',
  '回到大門旁拿手電筒的小桌，低頭看剛才放手電筒的位置旁邊，那張紙是媽媽留的。',
  '從客廳直穿走道進廚房，走到最裡面的流理臺，低頭找那本手寫食譜。',
  '從廚房出來沿走道走到底，左轉進阿嬤房裡。床尾梳妝台的桌面下有個抽屜。',
  '靠近臥室床尾的梳妝台，低頭往拉開的抽屜裡看，就能拿到音樂盒了。',
  '從阿嬤房裡出來，穿過走道直走進神明廳。轉身面向神明桌，找桌上的小相框。',
  '從神明廳回走道，左轉走到底，再左轉進客廳。開著手電筒，靠近小桌旁的鐵門才能開門。',
  '等兩扇鐵門都打開，從中間走到屋外，再轉身對著鐵門鎖門。',
]

// Only presentation and active-play time live here. The caller supplies the current objective.
export class Guidance {
  constructor(node) {
    this.node = node
    this.reset()
  }
  reset() {
    this.elapsed = 0
    this.next = 90
    this.last = -Infinity
    this.pending = 'auto'
    this.hide()
  }
  hide() {
    this.node.style.opacity = '0'
    this.node.textContent = ''
  }
  request(reason = 'manual') {
    if (reason !== 'auto' || this.elapsed - this.last > 12)
      this.pending = reason
  }
  update(dt, blocked, stage, out) {
    this.elapsed += dt
    const age = this.elapsed - this.last
    if (this.elapsed >= this.next) {
      if (age > 12 || this.next === 180) this.pending ||= 'auto'
      this.next = this.next === 90 ? 180 : Infinity
    }
    if (blocked) {
      if (this.node.textContent) {
        this.pending ||= 'auto'
        this.hide()
      }
      return
    }
    if (this.pending) {
      const late = this.elapsed >= 180
      const line = out
        ? '已經走出來了……回頭對著鐵門，把門鎖上。'
        : late
          ? locations[stage]
          : hints[stage]
      const text = this.pending === 'locked' ? '先等等……' + line : line
      this.pending = null
      if (text !== this.node.textContent || age >= 5) {
        this.node.textContent = text
        this.last = this.elapsed
        this.node.style.opacity = '0'
        return
      }
    }
    if (!this.node.textContent) return
    if (age >= 5.6) return this.hide()
    const fade = Math.min(1, age / 0.36, (5.6 - age) / 0.6)
    this.node.style.opacity = String(fade * fade * (3 - 2 * fade))
  }
}
