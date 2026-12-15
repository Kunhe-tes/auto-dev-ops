import { Fragment, useEffect, useRef, useState, type PointerEvent } from 'react'
import type { Menu, Config } from '../../../../../../api'
import './index.less'

export type Placement = Omit<Config['menu'], 'name'> & { directory: string }
interface Props {
  nodes: Menu[]
  name: string
  value: Placement
  onChange: (placement: Placement) => void
  disabled: boolean
}

export function locationAt(
  nodes: Menu[],
  index: number,
  parentId: string | null = null,
  directory = '根目录',
): Placement {
  if (!nodes.length) {
    return { parentId: null, referenceMenuId: null, position: 'first', directory }
  }
  return {
    parentId,
    directory,
    referenceMenuId: nodes[index === 0 ? 0 : index - 1].id,
    position: index === 0 ? 'before' : 'after',
  }
}

export default function MenuPosition({ nodes, name, value, onChange, disabled }: Props) {
  const list = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<{ x: number; y: number; target: string | null }>()
  const origin = useRef<{ x: number; y: number; pointer: number }>()
  const slots = new Map<string, Placement>()
  const label = name || '新菜单'
  const initial = locationAt(nodes, 1)
  const changed =
    value.referenceMenuId !== initial.referenceMenuId ||
    value.position !== initial.position ||
    value.parentId !== initial.parentId

  function cancel() {
    origin.current = undefined
    setDrag(undefined)
  }
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape' && origin.current) {
        e.preventDefault()
        cancel()
      }
    }
    window.addEventListener('keydown', escape, true)
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('keydown', escape, true)
      window.removeEventListener('blur', cancel)
    }
  }, [])

  // The whole row is a drop zone. At a folder boundary, indentation separates
  // the last position inside the folder from the position just after it.
  function targetAt(e: PointerEvent) {
    const box = list.current
    if (!box) {
      return null
    }
    const rect = box.getBoundingClientRect()
    if (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    ) {
      return null
    }
    let distance = Infinity
    let target: string | null = null
    for (const marker of box.querySelectorAll<HTMLElement>('[data-slot]')) {
      const { top, bottom, left } = marker.getBoundingClientRect()
      const score = Math.abs((top + bottom) / 2 - e.clientY) + Math.max(0, left - e.clientX) * 0.65
      if (score < distance) {
        distance = score
        target = marker.dataset.slot ?? null
      }
    }
    return target
  }
  function choose(next: Placement, keyboard = false) {
    if (disabled) {
      return
    }
    const rows = Array.from(list.current?.querySelectorAll<HTMLElement>('.menuRow') ?? [])
    const before = rows.map((row) => row.offsetTop)
    onChange(next)
    requestAnimationFrame(() => {
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        rows.forEach((row, i) => {
          const dy = before[i] - row.offsetTop
          if (dy) {
            row.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }], {
              duration: 170,
              easing: 'ease-out',
            })
          }
        })
      }
      const row = list.current?.querySelector<HTMLElement>('.inserted')
      row?.scrollIntoView({ block: 'nearest' })
      if (keyboard) {
        row?.focus({ preventScroll: true })
      }
    })
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const start = origin.current
    if (!start || start.pointer !== e.pointerId) {
      return
    }
    if (!drag && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 4) {
      return
    }
    const box = list.current
    if (box) {
      const rect = box.getBoundingClientRect()
      if (e.clientY < rect.top + 14) {
        box.scrollTop -= 10
      }
      if (e.clientY > rect.bottom - 14) {
        box.scrollTop += 10
      }
    }
    setDrag({ x: e.clientX, y: e.clientY, target: targetAt(e) })
  }

  function slot(group: Menu[], index: number, parent: string | null, directory: string) {
    const next = locationAt(group, index, parent, directory)
    const key = JSON.stringify([parent, index])
    const selected =
      next.parentId === value.parentId &&
      next.referenceMenuId === value.referenceMenuId &&
      next.position === value.position
    slots.set(key, next)
    if (selected) {
      return (
        <div
          className="inserted"
          data-slot={key}
          tabIndex={nodes.length && !disabled ? 0 : -1}
          aria-label={label + '，使用上下方向键移动菜单'}
          onKeyDown={(e) => {
            if (disabled || origin.current || !['ArrowUp', 'ArrowDown'].includes(e.key)) {
              return
            }
            e.preventDefault()
            const index = Array.from(slots.keys()).indexOf(key)
            const next = Array.from(slots.values())[index + (e.key === 'ArrowDown' ? 1 : -1)]
            if (next) {
              choose(next, true)
            }
          }}
          onPointerDown={(e) => {
            if (disabled || !nodes.length || !e.isPrimary || e.button !== 0) {
              return
            }
            e.currentTarget.setPointerCapture(e.pointerId)
            origin.current = { x: e.clientX, y: e.clientY, pointer: e.pointerId }
          }}
          onPointerMove={move}
          onLostPointerCapture={cancel}
          onPointerCancel={cancel}
          onPointerUp={(e) => {
            if (origin.current?.pointer !== e.pointerId) {
              return
            }
            const placement = drag && slots.get(targetAt(e) ?? '')
            cancel()
            if (placement && placement !== next) {
              choose(placement)
            }
          }}
        >
          {!!nodes.length && (
            <svg width="16" height="18" aria-hidden="true">
              {[4, 9, 14].map((y) => (
                <g key={y} fill="currentColor">
                  <circle cx="5" cy={y} r="1.4" />
                  <circle cx="11" cy={y} r="1.4" />
                </g>
              ))}
            </svg>
          )}
          <strong>{label}</strong>
          <small>新增</small>
        </div>
      )
    }
    return (
      <div
        data-slot={key}
        className={drag?.target === key ? 'marker over' : 'marker'}
        aria-hidden="true"
      />
    )
  }
  function tree(
    group: Menu[],
    parent: string | null = null,
    directory = '根目录',
  ): React.ReactNode {
    return (
      <>
        {slot(group, 0, parent, directory)}
        {group.map((n, i) => (
          <Fragment key={n.id}>
            <div className="menuRow">
              <svg
                width="17"
                height="17"
                viewBox="0 0 20 20"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
                fill="none"
              >
                <path
                  d={n.children.length ? 'M2 5h6l2 2h8v10H2z' : 'M4 2h8l4 4v12H4zM7 10h6m-6 3h5'}
                />
              </svg>
              {n.name}
            </div>
            {!!n.children.length && (
              <div className="nested">{tree(n.children, n.id, directory + ' / ' + n.name)}</div>
            )}
            {slot(group, i + 1, parent, directory)}
          </Fragment>
        ))}
      </>
    )
  }
  return (
    <div className="placement">
      <div className="heading">
        <h3>菜单位置</h3>
        {changed && (
          <button type="button" onClick={() => choose(initial)}>
            恢复默认
          </button>
        )}
      </div>
      <p>
        {nodes.length
          ? '拖动蓝色菜单调整位置，也可以选中后用 ↑ ↓ 移动。'
          : '当前没有菜单，新页面将作为第一个菜单。'}
      </p>
      <div ref={list} className={'menuList' + (drag ? ' dragging' : '')}>
        {tree(nodes)}
      </div>
      <div className="currentPath" aria-live="polite">
        当前位置　{value.directory} / <strong>{label}</strong>
      </div>
      {drag && (
        <div
          className="ghost"
          style={{ left: Math.min(drag.x + 14, window.innerWidth - 180), top: drag.y + 12 }}
        >
          ⠿　{label}
        </div>
      )}
    </div>
  )
}
