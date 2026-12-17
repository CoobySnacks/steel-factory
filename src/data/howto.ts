/** What to use, what the move is, and how to do it, in words for someone who has never done it. */
export interface HowTo { use: string; what: string; steps: string[]; feel: string }
const h = (use: string, what: string, steps: string[], feel: string): HowTo => ({ use, what, steps, feel })

const RACK = 'Half rack (the tall metal frame with hooks) and the long bar'
const CABLE = 'Cable station (the tall posts with pulleys)'
const CLIP = 'Clip on the handle, bar or rope, slide it to the height shown above, and push the pin into the weight you want.'
const ONE_SIDE = 'Do all the reps on one side, then the other.'

export const HOWTO: Record<string, HowTo> = {
  // Squat and leg
  'back-squat': h(RACK, 'Squat down and stand up with the bar across your upper back.', [
    'Set the bar on the hooks at chest height. Do one squat without it and set the safety arms a little below where the bar would be.',
    'Step under the bar so it sits on your upper back, not your neck. Hold it tight, stand up and take two steps back.',
    'Feet about shoulder width, toes slightly out. Take a breath and tighten your stomach.',
    'Sit down until your thighs are about level with the floor, back straight, then stand up. After the last rep, walk forward and set the bar on the hooks.'], 'Front of the thighs and glutes'),
  'front-squat': h(RACK, 'Squat with the bar resting on the front of your shoulders.', [
    'Set the bar on the hooks at chest height. Do one squat without it and set the safety arms a little below where the bar would be.',
    'Rest the bar on the front of your shoulders, fingertips under it, elbows high. Crossing your arms over the bar works too.',
    'Stand up, take two steps back and tighten your stomach.',
    'Squat straight down with your chest and elbows up, then stand up. After the last rep, walk forward and set the bar on the hooks.'], 'Front of the thighs, and your core'),
  'smith-squat': h('Smith machine (the bar that slides on rails)', 'Squat with the bar across your upper back while the rails guide it.', [
    'Set the bar at chest height and the safety stops just below your lowest point.',
    'Put the bar on your upper back, feet slightly in front of it. Turn the bar to unhook it.',
    'Sit down until your thighs are about level with the floor, then push up.',
    'Turn the bar to hook it again when you are done.'], 'Front of the thighs and glutes'),
  'leg-press': h('Leg press machine', 'Sit in the machine and push the foot platform away with your legs.', [
    'Push the pin into the weight you want. Sit with your back and hips flat on the pads, feet shoulder width in the middle of the foot platform.',
    'Bend your knees toward your chest as far as you can with your hips still on the seat.',
    'Push through your whole foot. Stop just before your knees lock.'], 'Front of the thighs and glutes'),
  'leg-press-single': h('Leg press machine', 'A leg press with one foot at a time.', [
    'Push the pin into the weight you want. Put one foot in the middle of the foot platform and the other on the floor.',
    'Bend the knee toward your chest with your hips flat on the seat.',
    `Push through your whole foot. Stop just before your knee locks. ${ONE_SIDE}`], 'Front of the thigh and glute'),
  'goblet-squat': h('One kettlebell or dumbbell', 'Squat while you hold one weight against your chest.', [
    'Hold a kettlebell by the sides of its handle, or a dumbbell upright by its top end, close to your chest.',
    'Feet about shoulder width, toes slightly out.',
    'Sit straight down with your chest up until your thighs are about level with the floor, then stand up.'], 'Front of the thighs and glutes'),
  'goblet-squat-heels': h('One kettlebell or dumbbell, and two small plates for your heels', 'A squat with your heels raised and one weight held at your chest.', [
    'Stand with both heels on small plates, toes on the floor.',
    'Hold a kettlebell by the sides of its handle, or a dumbbell upright by its top end, close to your chest.',
    'Squat straight down, let your knees go forward over your toes, then stand up.'], 'Front of the thighs'),
  'leg-extension': h('Leg extension machine (often the same one as the leg curl)', 'Sit down and straighten your knees against the pad.', [
    'Push the pin into the weight you want. Set the back pad so your knees line up with the joint the low pad swings from.',
    'Put the low pad on the front of your legs, just above your feet. Hold the handles and straighten your legs.',
    'Squeeze for a moment at the top and lower slowly.'], 'Front of the thighs'),
  'leg-extension-single': h('Leg extension machine (often the same one as the leg curl)', 'A leg extension with one leg at a time.', [
    'Set the back pad so your knee lines up with the joint the low pad swings from.',
    'Straighten one leg, squeeze for a moment and lower slowly.', ONE_SIDE], 'Front of the thigh'),
  'seated-leg-curl': h('Seated leg curl machine (often the same one as the leg extension)', 'Sit down and bend your knees to pull the pad under you.', [
    'Push the pin into the weight you want. Set the back pad so your knees line up with the joint the low pad swings from.',
    'Raise the low pad so you start with straight legs and your ankles resting on top of it. Bring the top pad down snug on your legs.',
    'Pull your heels down and back as far as they go.',
    'Let the pad come back up slowly.'], 'Back of the thighs'),
  'single-leg-curl': h('Seated leg curl machine (often the same one as the leg extension)', 'Sit down and bend one knee to pull the pad under you.', [
    'Push the pin into the weight you want. Set the back pad so your knee lines up with the joint the low pad swings from.',
    'Raise the low pad so you start with a straight leg and your ankle resting on top of it. Bring the top pad down snug on your leg.',
    'Pull one heel down and back. Keep the other leg relaxed.',
    `Let it come back up slowly. ${ONE_SIDE}`], 'Back of the thigh'),
  'rdl': h(RACK, 'Hold the bar, push your hips back and lower it along your legs, then stand up.', [
    'Set the bar just below hip height. Hold it with your hands just outside your legs, stand up and step back.',
    'Bend your knees a little and keep them there.',
    'Push your hips straight back. The bar slides down close to your legs and does not need to touch the floor.',
    'When you feel a full stretch behind your thighs, push your hips forward to stand up. After the last rep, walk forward and set the bar on the hooks.'], 'Back of the thighs and glutes, not your lower back'),
  'db-rdl': h('Two dumbbells', 'Hold the dumbbells, push your hips back and lower them along your legs, then stand up.', [
    'Stand with a dumbbell in each hand in front of your thighs, knees slightly bent.',
    'Push your hips straight back with a flat back. The dumbbells stay close to your legs.',
    'When you feel a full stretch behind your thighs, push your hips forward to stand up.'], 'Back of the thighs and glutes, not your lower back'),
  'single-leg-rdl': h('Two light dumbbells or kettlebells', 'Stand on one leg, lean forward from the hip, and come back up.', [
    'Hold the weights in front of your thighs. Stand on one leg with that knee slightly bent.',
    'Lean forward from the hip while the other leg goes back behind you, like a seesaw. Keep your back flat.',
    `Come back up by pushing your hip forward. ${ONE_SIDE}`], 'Back of the thigh and glute of the standing leg'),
  'split-squat': h('Two dumbbells or kettlebells, and a bench', 'A one-leg squat with your back foot up on a bench.', [
    'Stand a big step in front of the bench and put the top of one foot on it behind you.',
    'Hold the weights at your sides. Lower until your back knee is close to the floor.',
    `Push up through your front foot. ${ONE_SIDE}`], 'Thigh and glute of the front leg'),
  'smith-hip-thrust': h('Smith machine, a bench and a bar pad', 'Upper back on a bench, bar on your hips, lift your hips up.', [
    'Put a bench behind the bar with its long side facing the bar, where it can’t slide. Set the bar low and put a thick pad on it.',
    'Sit on the floor with your upper back against the bench and the bar across your hips. Turn the bar to unhook it.',
    'Feet flat, about under your knees. Push your hips up until your body is level from shoulders to knees.',
    'Squeeze your glutes for a moment and lower. Keep your chin tucked. Turn the bar to hook it again when you are done.'], 'Glutes (your butt)'),
  'hip-thrust': h('The long bar, a bench and a bar pad', 'Upper back on a bench, bar on your hips, lift your hips up.', [
    'Push the bench against something so it can’t slide. Put a thick pad on the bar.',
    'Sit on the floor, upper back against the long side of the bench. Roll the bar over your legs to your hips, or lift it there if it won’t roll over them.',
    'Feet flat, about under your knees. Push your hips up until your body is level from shoulders to knees.',
    'Squeeze your glutes for a moment and lower. Keep your chin tucked.'], 'Glutes (your butt)'),
  'smith-calf-raise': h('Smith machine, and a step or thick plate', 'Stand with your toes on a step, bar on your back, and rise onto your toes.', [
    'Put a step under the bar and set the safety stops just below your lowest point. Stand on it with the front half of your feet, bar on your upper back.',
    'Turn the bar to unhook it. Let your heels sink below the step.',
    'Rise as high as you can, hold for a moment, and lower slowly. Turn the bar to hook it again before you step down.'], 'Calves'),
  'calf-press': h('Leg press machine', 'Push the foot platform of the leg press with only your toes.', [
    'Push the pin into the weight you want. Sit with the front half of your feet on the low edge of the foot platform, heels hanging off.',
    'Push the platform out until your legs are almost straight. Keep them like that.',
    'Let your toes come back toward you, then push them away as far as you can.'], 'Calves'),
  'calf-press-single': h('Leg press machine', 'A calf press with one foot at a time.', [
    'Put the front half of one foot on the low edge of the foot platform, heel hanging off. Push until your leg is almost straight.',
    'Let your toes come back toward you, then push them away as far as you can.', ONE_SIDE], 'Calf'),
  // Press
  'bench-press': h('Half rack (the tall metal frame with hooks), a flat bench and the long bar', 'Lie on the bench, lower the bar to your chest and push it up.', [
    'Put the bench in the rack. Set the bar where you can reach it with slightly bent arms when you lie down, and the safety arms just below your chest.',
    'Lie with your eyes under the bar, feet flat on the floor. Hands a bit wider than your shoulders, thumbs around the bar.',
    'Pull your shoulder blades back and down. Lift the bar out over your chest.',
    'Lower it to the middle of your chest, elbows not straight out to the sides. Push it up. After the last rep, put it on the hooks with straight arms.'], 'Chest, front of the shoulders and back of the arms'),
  'db-bench': h('Two dumbbells and a flat bench', 'Lie on the bench and push two dumbbells up from your chest.', [
    'Sit with the dumbbells on your thighs, then lie back and bring them to your chest.',
    'Feet flat on the floor, shoulder blades back and down.',
    'Push both up over your chest, then lower them slowly to the sides of your chest.'], 'Chest'),
  'incline-db-press': h('Two dumbbells and a bench with a low slope, about 30 degrees', 'Lie back on a sloped bench and push two dumbbells up.', [
    'Set the back of the bench to a low slope, about 30 degrees.',
    'Lie back with the dumbbells at the top of your chest, feet flat on the floor.',
    'Push them up over your shoulders, then lower them slowly.'], 'Upper chest and front of the shoulders'),
  'chest-press': h('Chest press machine', 'Sit down and push the handles away from your chest.', [
    'Push the pin into the weight you want. Set the seat so the handles are level with the middle of your chest.',
    'Sit with your back against the pad, shoulder blades back.',
    'Push until your arms are almost straight, then come back slowly.'], 'Chest'),
  'chest-press-single': h('Chest press machine', 'A chest press with one arm at a time.', [
    'Set the seat so the handles are level with the middle of your chest.',
    'Push one handle away and don’t let your body turn.',
    `Come back slowly. ${ONE_SIDE}`], 'Chest'),
  'overhead-press': h(RACK, 'Stand and push the bar from your shoulders to over your head.', [
    'Set the bar at the top of your chest. Hold it just outside your shoulders and step back.',
    'Squeeze your glutes and tighten your stomach so your back doesn’t arch.',
    'Push the bar straight up. Move your head back a little to let it pass.',
    'Finish with the bar over the middle of your head, then lower it to your shoulders. After the last rep, walk forward and set it on the hooks.'], 'Shoulders and back of the arms'),
  'seated-db-press': h('Two dumbbells and a bench with the back almost upright', 'Sit and push two dumbbells from your shoulders to over your head.', [
    'Sit with your back against the pad and the dumbbells at your shoulders, palms forward.',
    'Push them up until your arms are straight.',
    'Lower slowly to about ear height.'], 'Shoulders'),
  'smith-press': h('Smith machine and a bench with the back almost upright', 'Sit and push the bar up over your head while the rails guide it.', [
    'Put the bench so the bar comes down just in front of your face. Set the safety stops just below chin height.',
    'Hands just outside your shoulders. Turn the bar to unhook it.',
    'Lower it to about your chin, then push up. Turn the bar to hook it again when you are done.'], 'Shoulders'),
  'cable-lateral': h(`${CABLE}, one handle at the bottom`, 'Lift your arm out to the side against the cable.', [
    CLIP,
    'Stand with your side to the cable. Hold the handle with the hand that is farther away, so the cable crosses in front of you.',
    'Keep the elbow slightly bent. Lift your arm out to the side up to shoulder height.',
    `Lower slowly. ${ONE_SIDE}`], 'Side of the shoulder'),
  'db-lateral': h('Two light dumbbells', 'Lift both arms out to the sides up to shoulder height.', [
    'Stand with the dumbbells at your sides, elbows slightly bent.',
    'Lift both arms out to the sides until they are level with your shoulders. Don’t swing.',
    'Lower slowly.'], 'Side of the shoulders'),
  // Pull
  'pull-up': h('Pull-up bar, the handles that face each other', 'Hang from the handles and pull yourself up until your chin is over them.', [
    'Hang with straight arms, palms facing each other.',
    'Pull your shoulders down first, then your elbows down to your ribs.',
    'Go up until your chin is over the handles. Lower all the way down slowly.'], 'Sides of the back and front of the arms'),
  'lat-pulldown': h('Lat pulldown machine (the seat with a long bar hanging above it)', 'Sit down and pull the bar from overhead to your upper chest.', [
    'Push the pin into the weight you want. Stand to grab the bar a bit wider than your shoulders, then sit down with your thighs snug under the pad.',
    'Lean back slightly and pull your elbows down until the bar reaches your upper chest.',
    'Let it go back up slowly until your arms are straight.'], 'Sides of the back'),
  'lat-pulldown-neutral': h('Lat pulldown machine with the short handle (your palms face each other)', 'Sit down and pull the short handle from overhead to your upper chest.', [
    'Push the pin into the weight you want. Stand to grab the handle, palms facing each other, then sit down with your thighs snug under the pad.',
    'Lean back slightly and pull your elbows down to your ribs.',
    'Let it go back up slowly until your arms are straight.'], 'Sides of the back'),
  'lat-pulldown-single': h('Lat pulldown machine with a single handle', 'A pulldown with one arm at a time.', [
    'Set the pad snug on your thighs and hold the handle with one hand.',
    'Pull your elbow down to your ribs without leaning to the side.',
    `Let it go back up slowly. ${ONE_SIDE}`], 'Side of the back'),
  'low-row': h('Low row machine (the one with a pad for your chest)', 'Sit with your chest on the pad and pull the handles toward you.', [
    'Push the pin into the weight you want. Set the seat so the handles are about level with your stomach, chest against the pad.',
    'Pull your elbows back and squeeze your shoulder blades together.',
    'Let the handles go forward slowly until your arms are straight. Keep your chest on the pad.'], 'Middle of the back'),
  'low-row-single': h('Low row machine (the one with a pad for your chest)', 'A row with one arm at a time.', [
    'Sit with your chest against the pad.',
    'Pull one elbow back without turning your body.',
    `Let the handle go forward slowly. ${ONE_SIDE}`], 'Middle of the back'),
  'chest-supported-row': h('Two dumbbells and a sloped bench', 'Lie on your stomach on a sloped bench and pull two dumbbells up.', [
    'Set the bench to about 30 to 45 degrees. Put your chest on it and your feet on the floor.',
    'Let the dumbbells hang straight down.',
    'Pull your elbows up and back, squeeze your shoulder blades together, and lower slowly.'], 'Middle of the back'),
  'db-row': h('One dumbbell, and a bench or something steady to lean on', 'Lean on the bench with one hand and pull the dumbbell to your hip.', [
    'Put one hand on the bench, and that knee too if you like. Keep your back flat.',
    'Let the dumbbell hang straight down from your free hand.',
    `Pull your elbow up toward your hip, then lower slowly. ${ONE_SIDE}`], 'Sides and middle of the back'),
  'reverse-fly': h('Reverse fly machine (the chest fly machine, used facing the pad)', 'Sit facing the pad and open your arms out and back.', [
    'Push the pin into the weight you want. Set the arms of the machine so the handles start close together in front of you.',
    'Sit with your chest on the pad. Set the seat so the handles are at shoulder height.',
    'With your elbows slightly bent, open your arms out and back.',
    'Stop when they are in line with your shoulders and come back slowly.'], 'Back of the shoulders'),
  'reverse-fly-single': h('Reverse fly machine (the chest fly machine, used facing the pad)', 'A reverse fly with one arm at a time.', [
    'Set the arm of the machine so the handle starts in front of you. Sit with your chest on the pad, handle at shoulder height.',
    'Open one arm out and back without turning your body.',
    `Come back slowly. ${ONE_SIDE}`], 'Back of the shoulder'),
  'face-pull': h(`${CABLE}, rope at about face height`, 'Pull the rope toward your face with your elbows high.', [
    CLIP,
    'Hold the ends of the rope and step back until your arms are straight.',
    'Pull the rope toward your face and spread the ends apart, elbows out to the sides.',
    'Squeeze your shoulder blades together and go back slowly.'], 'Back of the shoulders and upper back'),
  'db-reverse-fly': h('Two light dumbbells', 'Bend forward and open your arms out to the sides.', [
    'Push your hips back and lean forward with a flat back, knees slightly bent.',
    'Let the dumbbells hang under your chest, elbows slightly bent.',
    'Open your arms out to the sides up to shoulder height, then lower slowly.'], 'Back of the shoulders'),
  // Arms
  'ez-curl': h('EZ-bar (the short zigzag bar)', 'Stand and curl the bar up to your chest.', [
    'Hold the bar on the angled parts, palms up, elbows at your sides.',
    'Bend your elbows to bring the bar up. Don’t swing or lean back.',
    'Lower slowly until your arms are straight.'], 'Front of the upper arms'),
  'db-curl': h('Two dumbbells', 'Stand and curl the dumbbells up to your shoulders.', [
    'Stand with the dumbbells at your sides, palms forward.',
    'Bend your elbows to bring them up. Your elbows stay at your sides.',
    'Lower slowly until your arms are straight.'], 'Front of the upper arms'),
  'incline-curl': h('Two dumbbells and a bench sloped back, about 60 degrees', 'Sit back on a sloped bench and curl the dumbbells up.', [
    'Sit with your back against the pad and let your arms hang straight down.',
    'Curl both up with your palms up. Your elbows stay where they are.',
    'Lower slowly until your arms are straight.'], 'Front of the upper arms'),
  'hammer-curl': h('Two dumbbells', 'A curl with your palms facing each other, like holding two hammers.', [
    'Stand with the dumbbells at your sides, palms facing in.',
    'Bend your elbows to bring them up. Keep your palms facing each other.',
    'Lower slowly until your arms are straight.'], 'Front of the upper arms and the forearms'),
  'rope-pushdown': h(`${CABLE}, rope at the top`, 'Push the rope down until your arms are straight.', [
    CLIP,
    'Stand close to the cable and hold the rope, elbows at your sides.',
    'Push down until your arms are straight and spread the ends of the rope.',
    'Let it come up slowly to chest height. Only your forearms move.'], 'Back of the upper arms'),
  'bar-pushdown': h(`${CABLE}, short straight bar at the top`, 'Push the bar down until your arms are straight.', [
    CLIP,
    'Stand close to the cable, palms down on the bar, elbows at your sides.',
    'Push down until your arms are straight.',
    'Let it come up slowly to chest height. Only your forearms move.'], 'Back of the upper arms'),
  'pushdown-single': h(`${CABLE}, single handle at the top`, 'A pushdown with one arm at a time.', [
    CLIP,
    'Hold the handle with one hand, elbow at your side.',
    'Push down until your arm is straight.',
    `Let it come up slowly. ${ONE_SIDE}`], 'Back of the upper arm'),
  'cable-oh-triceps': h(`${CABLE}, rope at about shoulder height`, 'Face away from the cable and straighten your arms overhead.', [
    CLIP,
    'Hold the rope behind your head, turn your back to the cable and take a step forward.',
    'Lean forward a little, elbows next to your head.',
    'Straighten your arms up and forward, then bend them slowly until you feel a stretch.'], 'Back of the upper arms'),
  'cable-oh-triceps-single': h(`${CABLE}, single handle at about shoulder height`, 'An overhead triceps extension with one arm at a time.', [
    CLIP,
    'Hold the handle behind your head with one hand, back to the cable.',
    'Straighten your arm up and forward. Your elbow stays next to your head.',
    `Bend it slowly until you feel a stretch. ${ONE_SIDE}`], 'Back of the upper arm'),
  'db-oh-triceps': h('One dumbbell', 'Hold a dumbbell overhead and bend your elbows to lower it behind your head.', [
    'Stand tall. Hold the dumbbell upright with both palms flat under the top end, and push it overhead.',
    'Bend your elbows to lower it behind your head. Keep them pointing forward.',
    'Straighten your arms again.'], 'Back of the upper arms'),
  // Core and conditioning
  'bird-dog': h('A mat', 'On hands and knees, reach out the opposite arm and leg.', [
    'Start on your hands and knees with a flat back.',
    'Reach one arm forward and the opposite leg back until both are level with your body.',
    `Hold for 2 seconds without letting your hips turn, and come back. Do all the reps, then switch to the other arm and leg.`], 'Core and lower back'),
  'cable-crunch': h(`${CABLE}, rope at the top`, 'Kneel down and curl your chest toward your hips against the cable.', [
    CLIP,
    'Kneel facing the cable and hold the rope next to your head.',
    'Keep your hips still. Round your back and bring your elbows toward your thighs.',
    'Come back up slowly. Your stomach does the work, not your arms.'], 'Stomach'),
  'db-crunch': h('One dumbbell and a mat', 'Lie on your back and curl your shoulders off the floor.', [
    'Lie on your back, knees bent, feet flat.',
    'Curl your head and shoulders off the floor. Your lower back stays down.',
    'Lower slowly.'], 'Stomach'),
  'hanging-knee-raise': h('Pull-up bar', 'Hang from the bar and bring your knees up to your chest.', [
    'Hang with straight arms and your body still.',
    'Bring your knees up as high as you can and tip your hips up at the end.',
    'Lower slowly. Don’t swing.'], 'Lower stomach and front of the hips'),
  'lying-leg-raise': h('A mat', 'Lie on your back and lift your legs.', [
    'Lie on your back, legs straight, hands under your hips.',
    'Lift your legs until they point up.',
    'Lower them slowly, only as far as your lower back stays on the floor. Bend your knees if that is too hard.'], 'Lower stomach'),
  'pallof': h(`${CABLE}, single handle at chest height`, 'Stand side-on to the cable, push the handle straight out, and don’t let it turn you.', [
    CLIP,
    'Stand side-on to the cable with both hands on the handle at your chest. Take a step away from the machine.',
    'Push your hands straight out in front of you, hold for a moment, and bring them back.',
    'The cable tries to turn you toward it. Stay facing forward. Do all the reps on one side, then turn around for the other.'], 'Sides of the stomach'),
  'side-plank': h('A mat', 'Hold your body straight on one forearm.', [
    'Lie on your side with your elbow under your shoulder, feet on top of each other.',
    'Lift your hips until your body is a straight line and hold.',
    'Keep breathing. Then do the other side.'], 'Side of the stomach'),
  'battle-ropes': h('Battle ropes', 'Make fast waves with two heavy ropes.', [
    'Hold one end in each hand, knees bent, chest up.',
    'Move your arms up and down, one after the other, as fast as you can for 20 seconds.',
    'Rest for 40 seconds. That is one round. The timer tells you when.'], 'Shoulders, arms, and your breathing'),
  'ski-sprint': h('SkiErg (the standing machine with two handles overhead)', 'Pull both handles down hard, like cross-country skiing.', [
    'Stand facing the machine and hold the handles above your head.',
    'Pull both down past your hips while you bend your knees and hips. Stand up tall again.',
    'Go hard for 20 seconds, rest for 40. That is one round.'], 'Back, arms, stomach, and your breathing'),
  'bike-sprint': h('Exercise bike', 'Pedal as hard as you can in short bursts.', [
    'Set the seat so your knee is slightly bent at the bottom of the pedal.',
    'Add enough resistance that you don’t bounce.',
    'Go hard for 20 seconds, pedal slowly for 40. That is one round.'], 'Legs, and your breathing'),
  'rower-sprint': h('Rowing machine', 'Row as hard as you can in short bursts.', [
    'Strap your feet in. Start with your knees bent and arms straight.',
    'Push with your legs first, then lean back a little and pull the handle to your ribs. Go back in the reverse order.',
    'Go hard for 20 seconds, row slowly for 40. That is one round.'], 'Legs, back, and your breathing'),
  'carry': h('Two heavy dumbbells or kettlebells', 'Pick up two heavy weights and walk with them.', [
    'Stand between the weights, bend your knees and pick them up with a flat back.',
    'Walk the distance with the weights at your sides. Don’t lean.',
    'Put them down with a flat back too.'], 'Grip, upper back and stomach'),
  'ab-wheel': h('Ab wheel and a mat', 'Kneel and roll the wheel forward, then pull it back.', [
    'Kneel on the mat with your hands on the wheel under your shoulders.',
    'Tighten your stomach and glutes. Roll forward, but stop before your lower back sags.',
    'Pull the wheel back to the start.'], 'Stomach'),
  'front-plank': h('A mat', 'Hold your body straight on your forearms and toes.', [
    'Elbows under your shoulders, body in one straight line.',
    'Squeeze your glutes and tighten your stomach.',
    'Hold and keep breathing. Stop when your hips sink.'], 'Stomach'),
  'dead-bug-ball': h('Medicine ball and a mat', 'Lie on your back with a ball over your chest and lower one leg at a time.', [
    'Lie on your back and hold the ball straight up over your chest. Lift your feet and bend your knees so they are right above your hips.',
    'Press your lower back into the floor. Slowly straighten one leg until it is just above the floor.',
    `Bring it back. ${ONE_SIDE}`], 'Stomach'),
  'dead-bug': h('A mat', 'Lie on your back and lower the opposite arm and leg.', [
    'Lie on your back with your arms straight up. Lift your feet and bend your knees so they are right above your hips.',
    'Press your lower back into the floor. Slowly lower one arm past your head and the opposite leg toward the floor.',
    `Bring them back. Do all the reps, then switch to the other arm and leg.`], 'Stomach'),
}
