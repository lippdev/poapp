import Image from 'next/image'

export function SynapseLogo({ size = 32, showName = true }: { size?: number; showName?: boolean }) {
  return (
    <span className="synapse-brand">
      <Image src="/synapse.svg" alt={showName ? '' : 'Synapse'} width={size} height={size} />
      {showName && <span>Synapse</span>}
    </span>
  )
}
