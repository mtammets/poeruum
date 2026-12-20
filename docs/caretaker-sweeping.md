# Caretaker sweeping reference

The model has a wide rectangular brush head, so its work animation uses a push-broom stroke. This is a specific choice for this tool, not a claim that every broom is used this way.

## References inspected

- [Clarksville-Montgomery County custodial training manual, page 6](https://employees.cmcss.net/misc/ViewISO?filename=OPS-M001.pdf#page=6): a hand near the handle end supplies the push; the other guides farther down with a loose sliding grip. The brush travels forward smoothly, then lifts for its return. Feet are apart and the body follows the work.
- [UAB School of Health Professions: sweeping, mopping and vacuuming](https://www.uab.edu/shp/toneyourbones/step-5-strength-balance-and-posture/posture/sweeping-mopping-vacuuming): text and correct/incorrect photographs show an upright working posture, arms near the body and movement through the legs.
- [Thrive: sweeping outdoors](https://www.thrive.org.uk/get-gardening/activities/sweeping-outdoors/): the outdoor broom photograph was inspected for the handle/head relationship and two-hand grip. Its bent posture was not used as the posture target.

## Model corrections

The previous shaft leaned sideways across the broad head. Both hands had the same orientation, both grips were fixed, and the feet and torso stood still. A forward-moving brush alone did not establish the correct action.

The shaft now leans in the brush head's fore/aft plane. The right hand holds near the end; the left guides lower down and permits a small slide during the push. Gloved fingers surround the shaft, palms face the wrists, and the thumbs differ between the pushing and supporting grips.

The feet enter a staggered stance in two steps, then stay planted. Hip movement and a small forward body inclination accompany the stroke. The return has separate lift, travel and lowering phases. Lifting pivots the broom around the upper grip, avoiding a handle end rising into the chin. Head and shaft remain one rigid tool. The free hand moves in front of the torso before reaching across to grip the handle.

The exact distances, 45-degree working shaft angle and 2.2-second cycle are animation choices adapted to this stylized character's proportions, not measurements claimed from the references.

## Verification

`scripts/test-mall-caretaker-pose.mjs` checks rigid tool dimensions, grip attachment and separation, limb reach, planted soles, weight shift, ground contact, head clearance, transitions, and the rendered shaft, grip openings and bristles at different scales and floor heights. Visual review uses front/side frames at the start, extension, return, placement and carry poses. These checks complement the reference comparison; numerical consistency alone does not establish a believable motion.
