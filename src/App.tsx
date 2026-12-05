import Lab from './screens/Lab.tsx'

export default function App() {
  if (location.pathname === '/lab') return <Lab />
  return <h1>North Pole</h1>
}
