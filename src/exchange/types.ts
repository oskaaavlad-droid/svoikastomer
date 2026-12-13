export type Dependency = {
  from: string
  ref: string
  target: string
  reason: string
  state: 'local' | 'external' | 'missing' | 'unresolved'
}
export type Report = {
  pages: string[]
  files: { path: string; kind: string; size: number }[]
  dependencies: Dependency[]
  unused: string[]
  unknown: string[]
  notes: string[]
  components: string[]
  native?: number
  code?: number
}
export type SourceTree = {
  original: { path: string; base64: string }[]
  changes: { path: string; text: string }[]
  report: Report
}
