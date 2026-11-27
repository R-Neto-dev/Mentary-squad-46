import { CartoonButton } from './cartoon-button'

export function Demo() {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
      <CartoonButton label="Click me!" onClick={() => alert('Button clicked!')} />
      <CartoonButton label="Click me!" color="bg-purple-400" hasHighlight={false} disabled />
    </div>
  )
}
