// An interior cutaway can place its camera outside the glass. Its content
// still belongs to the interior; never decode both LED films for that view.
export const exteriorLedView=shot=>shot.space==='exterior'||shot.role==='entry-outside';
