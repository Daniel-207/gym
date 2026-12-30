import { useLayoutEffect } from 'react'
import { applyScroll, go, useRoute } from './router.ts'
import { ExerciseDetail } from './screens/ExerciseDetail.tsx'
import { Exercises } from './screens/Exercises.tsx'
import { Templates } from './screens/Templates.tsx'
import { TemplateDetail } from './screens/TemplateDetail.tsx'
import { Training } from './screens/Training.tsx'
import { Weight } from './screens/Weight.tsx'
import { WorkoutScreen } from './screens/WorkoutScreen.tsx'
import { ActionHost, Icon, type IconName } from './ui.tsx'

const TABS: [string, string, IconName][] = [
  ['/training', 'Training', 'dumbbell'],
  ['/templates', 'Vorlagen', 'copy'],
  ['/exercises', 'Übungen', 'list'],
  ['/weight', 'Gewicht', 'scale'],
]

export function App() {
  const route = useRoute()
  useLayoutEffect(applyScroll, [route])
  const [, page, id, view] = route.split('/')
  const isTab = TABS.some(([path]) => path === route)

  return (
    <>
      {page === 'exercise' && id ? <ExerciseDetail key={id} id={id} />
        : page === 'template' && id ? <TemplateDetail key={id} id={id} />
        : page === 'workout' && id ? <WorkoutScreen key={id} id={id} overview={view === 'all'} />
        : page === 'templates' ? <Templates />
        : page === 'exercises' ? <Exercises />
        : page === 'weight' ? <Weight />
        : <Training />}
      {isTab && (
        <nav className="tabbar" aria-label="Hauptnavigation">
          {TABS.map(([path, label, icon]) => (
            <button key={path} aria-current={route === path ? 'page' : undefined} onClick={() => go(path, true)}>
              <Icon name={icon} /><span>{label}</span>
            </button>
          ))}
        </nav>
      )}
      <ActionHost />
    </>
  )
}
