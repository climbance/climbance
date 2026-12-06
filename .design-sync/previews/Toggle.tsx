import { Toggle } from 'climbance'

export const Variants = () => (
  <div className="flex flex-wrap items-center gap-2">
    <Toggle>Lessons</Toggle>
    <Toggle defaultPressed>Lessons</Toggle>
    <Toggle variant="outline">Lessons</Toggle>
    <Toggle variant="outline" defaultPressed>Lessons</Toggle>
  </div>
)

export const Sizes = () => (
  <div className="flex flex-wrap items-center gap-2">
    <Toggle variant="outline" size="sm">Lessons</Toggle>
    <Toggle variant="outline">Lessons</Toggle>
    <Toggle variant="outline" size="lg">Lessons</Toggle>
  </div>
)

export const Disabled = () => (
  <div className="flex flex-wrap items-center gap-2">
    <Toggle variant="outline" disabled>Lessons</Toggle>
    <Toggle variant="outline" disabled defaultPressed>Lessons</Toggle>
  </div>
)
