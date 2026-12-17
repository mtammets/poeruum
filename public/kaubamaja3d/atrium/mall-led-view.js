// Select the interior or exterior architectural programme. An interior
// cutaway can sit outside the glass; the facade movie separately follows
// its physical front face and frustum, rather than this shot classification.
export const exteriorLedView=shot=>shot.space==='exterior'||shot.role==='entry-outside';
