export const WHY: { title: string; body: string }[] = [
  { title: 'Three lifting days', body: 'Three full-body sessions with a running day after each one means every barbell session starts recovered, and every muscle is trained three times a week.' },
  { title: 'Each muscle at least twice a week', body: 'A pooled analysis of training-frequency studies found more growth from training a muscle twice a week than once (Schoenfeld et al., 2016).' },
  { title: 'About ten hard sets per muscle per week', body: 'Growth rises with weekly sets, and ten or more beat fewer (Schoenfeld et al., 2017).' },
  { title: 'Running does not cost muscle', body: 'A 2022 analysis of 43 studies found that adding aerobic training did not reduce muscle growth or maximal strength (Schumann et al., 2022).' },
  { title: 'Size before strength', body: 'Each build block ends with its heaviest weeks, so the rep-max check lands when you are strongest.' },
  { title: 'Reps or weight, both count', body: 'An eight-week trial in trained lifters found that adding reps built about as much muscle and strength as adding weight (Plotkin et al., 2022). That is why light lifts earn a big jump with reps first.' },
  { title: 'A small surplus is enough', body: 'In a small trial of trained lifters, faster weight gain mostly added fat rather than muscle or strength (Helms et al., 2023). So in the fall, a flat weight is fine as long as the lifts keep climbing.' },
  { title: 'Heavy lifting through the cut', body: 'Keeping the same weight on the bar while calories are down is the signal to keep muscle. Sets drop by a third so recovery fits the smaller food budget.' },
]

export const HOW_WEIGHTS_MOVE: { when: string; then: string }[] = [
  { when: 'Every set hits the top of the rep range', then: 'The weight goes up one step next time and the reps start again at the bottom of the range.' },
  { when: 'You beat the top by 2 or more on every set, early in a phase', then: 'On the main lifts, the weight goes up two steps.' },
  { when: 'You are inside the range but not at the top on every set', then: 'Same weight. The goal is to beat last time’s reps.' },
  { when: 'The first set falls short of the range', then: 'Same weight once more. Twice in a row and the weight drops 10%, or 5% during the Spring cut.' },
  { when: 'One step is a big jump, like 10 to 15 lb on lateral raises', then: 'You earn it with extra reps first, up to 30. After the jump, fewer reps than the range is fine while you build back up.' },
  { when: 'Carries, Pallof press and dead bugs', then: 'Up one step after three clean sessions in a row.' },
  { when: 'Planks, bird dogs and other body-weight core', then: 'Once every set hits the top, make the move harder instead of holding it longer.' },
  { when: 'A machine runs out of weight', then: 'Enter its limit in Settings. The app switches to one leg or one arm at half the weight and builds from there.' },
  { when: 'You skip a set', then: 'It never raises the weight and never counts against you.' },
  { when: 'A new phase changes the rep range', then: 'The app takes your best estimated max from the last three weeks and works out the weight that fits the new range.' },
  { when: 'It is a deload week', then: 'Main lifts drop to 80% for two sets of 5. Nothing you log that week changes your working weights.' },
  { when: 'You have been away', then: 'After 10 days you restart at 90%. After 21 days, at 80%.' },
  { when: 'Something hurts', then: 'Tap “Pain above 3/10”. The app swaps the exercise, offers the swap first next time, and never counts it as a failed session.' },
]
export const E1RM_NOTE = 'Estimated max = weight × (1 + reps ÷ 30), from any set of 12 reps or fewer. For pull-ups, the weight is your body weight plus what you added. There are no one-rep attempts in this program, ever.'
