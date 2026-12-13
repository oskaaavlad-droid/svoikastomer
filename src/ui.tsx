import { t } from './locales'
import { type ReactNode } from 'react'
import {
  Code2,
  Images,
  GalleryHorizontal,
  PanelsTopLeft,
  ListCollapse,
  PanelTopOpen,
  ChevronDownSquare,
  PaintBucket,
  MoveHorizontal,
  Hash,
  ChartNoAxesColumn,
  FlipHorizontal,
  ChevronDown,
  ChevronRight,
  Type,
  Image,
  Square,
  MousePointer2,
  Layers,
  Box,
  Frame,
  PanelTop,
  FormInput,
  Video,
  Minus,
  Circle,
  Link,
  LayoutTemplate,
  type LucideIcon,
} from 'lucide-react'
export const icons: Record<string, LucideIcon> = {
  'Image Gallery': Images,
  Code: Code2,
  Carousel: GalleryHorizontal,
  Tabs: PanelsTopLeft,
  Accordion: ListCollapse,
  Modal: PanelTopOpen,
  Dropdown: ChevronDownSquare,
  'Video Background': Video,
  'Gradient Background': PaintBucket,
  Marquee: MoveHorizontal,
  Counter: Hash,
  'Progress Bar': ChartNoAxesColumn,
  'Interactive Card': FlipHorizontal,
  Icon: Hash,
  SVG: Image,
  Section: Frame,
  Group: Layers,
  Text: Type,
  Heading: Type,
  Paragraph: Type,
  Link,
  Image,
  Button: MousePointer2,
  Input: FormInput,
  Form: FormInput,
  Navbar: PanelTop,
  Video,
  Line: Minus,
  Divider: Minus,
  Circle,
  Container: Box,
  Card: LayoutTemplate,
  Frame,
}
export function Icon({ name }: { name: string }) {
  const I = icons[name] ?? Square
  return <I />
}
export function Btn({
  icon: I,
  title,
  run,
  on,
  disabled,
  children,
}: {
  icon?: LucideIcon
  title: string
  run: () => void
  on?: boolean
  disabled?: boolean
  children?: ReactNode
}) {
  return (
    <button
      title={t(title)}
      aria-label={t(title)}
      disabled={disabled}
      className={on ? 'active' : ''}
      onClick={run}
    >
      {I && <I />}
      {children}
    </button>
  )
}
export function Field({
  label,
  value,
  on,
  type = 'text',
  min,
  max,
}: {
  label: string
  value: number | string
  on: (s: string) => void
  type?: string
  min?: number
  max?: number
}) {
  const num = typeof value === 'number'
  return (
    <label className="field">
      {t(label)}
      <input
        aria-label={t(label)}
        key={value}
        step={num ? 'any' : undefined}
        type={num ? 'number' : type}
        min={min}
        max={max}
        defaultValue={value}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
        onBlur={(e) => {
          const v = e.target.value
          if (v !== String(value) && e.target.validity.valid && (!num || v)) on(v)
          // A clamped edit can keep the same key and therefore the same DOM input.
          e.target.value = String(value)
        }}
      />
    </label>
  )
}
export function Arrow({ closed }: { closed?: boolean }) {
  return closed ? <ChevronRight size={14} /> : <ChevronDown size={14} />
}
export function FilePicker(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="filePicker">
      {t(props.multiple ? 'Choose files' : 'Choose file')}
      <input {...props} type="file" />
    </label>
  )
}
