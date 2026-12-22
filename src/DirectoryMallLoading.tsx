export default function DirectoryMallLoading({ active = true }: { active?: boolean }) {
  return <div className="directory-mall__loading" data-visible={active ? 'true' : undefined}
    role={active ? 'status' : undefined} aria-hidden={!active}>
    <span>Kaubamaja reaalajavaade valmistub.</span>
  </div>
}
