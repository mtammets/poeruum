export default function DirectoryMallLoading({ active = true }: { active?: boolean }) {
  return <div className="directory-mall__loading" data-visible={active ? 'true' : undefined}
    role={active ? 'status' : undefined} aria-hidden={!active}>
    <span className="directory-mall__spinner" aria-hidden="true" />
    <span>Laeb…</span>
  </div>
}
