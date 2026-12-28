/* Scenes, conditions, words. Plain language first; clinical detail lives under `study`. */
(function () {
const W = [1, .96, .86], AM = [1, .72, .34];
const SCENES = {
  family:  { t: 'Family',   fov: 60, near: 1.3, far: .2,  gaze: [.505, .465], focus: [.56, .5] },
  face:    { t: 'A loved one', fov: 40, near: 1.4, far: .5, gaze: [.505, .36], focus: [.6, .44] },
  street:  { t: 'Crossing', fov: 55, near: .5,  far: 0,   gaze: [.405, .68], focus: [.5, .7] },
  night:   { t: 'Night drive', fov: 55, near: .5, far: 0, night: 1, gaze: [.505, .50], focus: [.49, .5],
             lights: [[.4208, .4745, 1.5, .34, W], [.4646, .4745, 1.5, .34, W], [.4075, .2065, .55, .3, AM], [.3635, .0825, .7, .38, AM]] },
  phone:   { t: 'A message', fov: 43, near: 4, far: 0,   gaze: [.452, .50], focus: [.452, .53] },
  book:    { t: 'Reading',  fov: 40, near: 3, far: 1.5,  gaze: [.45, .36], focus: [.5, .5] },
  school:  { t: 'School',   fov: 55, near: .9, far: .15, gaze: [.36, .24], focus: [.42, .36] },
  stairs:  { t: 'Stairs',   fov: 60, near: 1, far: .1,   gaze: [.5, .72], focus: [.5, .6] },
  grocery: { t: 'Groceries', fov: 60, near: .8, far: .5, gaze: [.5, .5], focus: [.5, .5] },
  kitchen: { t: 'Morning coffee', fov: 40, near: 1.7, far: .7, gaze: [.34, .7], focus: [.5, .6] },
  snow:    { t: 'Bright day', fov: 60, near: .4, far: 0, gaze: [.495, .5], focus: [.5, .45] },
  sky:     { t: 'Snow',     fov: 60, near: .1, far: .05, gaze: [.62, .52], focus: [.55, .5] },
  dinner:  { t: 'Restaurant', fov: 65, near: .7, far: .1, gaze: [.43, .66], focus: [.45, .55] },
  couple:  { t: 'Dad',      fov: 45, near: .7, far: .1,  gaze: [.375, .37], focus: [.47, .42] }
};
for (const k in SCENES) Object.assign(SCENES[k], { id: k, src: `img/${k}.webp`, depth: `img/${k}-d.webp` });

const c01 = x => Math.max(0, Math.min(1, x)), L = (a, b, t) => a + (b - a) * c01(t), S = (a, b, t) => { t = c01((t - a) / (b - a)); return t * t * (3 - 2 * t); };
const CLEAR = { acc: 8 }, OLD = { acc: 4 };

const fx = {
  glaucoma: t => ({ acc: 4, arcI: S(0, 1.02, t) , arcS: S(.3, 1.1, t) * .97, fade: .32 * t, night: .22 * t, haze: .06 * t }),
  amd: (t, v) => v === 'wet'
    ? { acc: 4, warp: L(.35, 1.25, t), cen: S(.12, .9, t), cenR: L(3, 8, t), smudge: L(.12, .5, t), fade: .18 * t }
    : { acc: 4, warp: L(.12, .42, t), cen: S(.08, .95, t), cenR: L(2.6, 9, t), smudge: .22 * t, fade: .3 * t, night: .3 * t },
  dr: (t, v) => v === 'swelling' ? { acc: 4, swell: L(.5, 1.7, t), warp: L(.05, .45, t), patch: .28 * S(.3, 1, t), fade: .25 * t }
    : { acc: 4, patch: L(.12, .95, t), swell: L(.1, 1.0, t), float: L(0, .7, t), bleed: S(.52, 1, t) * .92, fade: .3 * t },
  cataract: t => ({ sph: -.6 * t, acc: .3, haze: L(.14, .92, t), yellow: L(.1, .72, t), fade: .35 * t, glare: L(.18, 1, t), halo: L(.15, .55, t), star: L(.12, .45, t), night: .3 * t }),
  presbyopia: t => ({ acc: L(2.35, .35, t) }),
  myopia: t => ({ sph: -L(.75, 6.5, t), acc: 8 }),
  hyperopia: t => ({ sph: L(1.5, 6, t), acc: 2.2 }),
  astigmatism: (t, v) => { const c = L(.75, 4.25, t); return { cyl: -c, sph: 0, axis: v === 'against' ? 90 : v === 'oblique' ? 45 : 180, acc: 0.6, pupil: 4 }; },
  dryeye: t => ({ acc: 4, tear: L(.38, 1.15, t), star: .35 * t, glare: .22 * t, fade: .1 * t }),
  pvd: (t, v) => ({ acc: 4, float: L(.55, 1, S(0, .5, t)), flash: S(.3, .55, t) * .9, bleed: .18 * S(.45, .7, t), curtain: S(.66, 1, t) * .72 }),
  amblyopia: t => ({ acc: 8, crowd: L(.32, 1.25, t), fade: L(.12, .5, t) }),
  cvd: (t, v) => ({ acc: 8, cvd: L(.45, 1, t), cvdT: v === 'protan' ? 0 : v === 'tritan' ? 2 : 1 }),
  keratoconus: t => ({ sph: -.5 * t, cyl: -1.2 * t, axis: 70, acc: 8, ghost: L(.16, .95, t), ghostA: 1.25, halo: .4 * t, star: L(.12, .45, t), glare: .35 * t, haze: .1 * t }),
  rp: t => ({ acc: 6, tunnel: L(0, 1, t), night: L(.45, 1, t), fade: .3 * t, desat: .2 * t }),
  xlrs: t => ({ acc: 6, split: L(.3, 1, t), cen: .55 * S(.3, 1, t), cenR: 4.5, fade: .22 * t, patch: .4 * S(.6, 1, t) })
};

const SRC = {
  crabb: ['Crabb et al. How does glaucoma look? Ophthalmology 2013', 'https://doi.org/10.1016/j.ophtha.2012.11.043'],
  light: ['LiGHT trial, visual field outcomes. Ophthalmology 2026', 'https://doi.org/10.1016/j.ophtha.2025.09.023'],
  light6: ['LiGHT trial, six-year results. Ophthalmology 2023', 'https://doi.org/10.1016/j.ophtha.2022.09.009'],
  cigts: ['Newman-Casey et al. Medication adherence and visual field loss (CIGTS). 2020', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7093219/'],
  taylor: ['Taylor et al. Seeing it differently: self-reported description of vision loss in dry AMD. 2018', 'https://doi.org/10.1111/opo.12419'],
  areds: ['National Eye Institute. AREDS/AREDS2 major findings', 'https://www.nei.nih.gov/research/clinical-trials/age-related-eye-disease-study-areds/areds-background-and-results'],
  neidr: ['National Eye Institute. Diabetic retinopathy', 'https://www.nei.nih.gov/learn-about-eye-health/eye-conditions-and-diseases/diabetic-retinopathy'],
  crash: ['Schlenker et al. Cataract surgery and traffic crashes. JAMA Ophthalmology 2018', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6142973'],
  iol: ['Cochrane review. Multifocal versus monofocal lenses after cataract extraction', 'https://doi.org/10.1002/14651858.CD003169.pub4'],
  khan: ['Khandelwal et al. Multifocal versus monofocal lenses: meta-analysis. 2018', 'https://doi.org/10.1007/s00417-018-04218-6'],
  myop: ['Cochrane living review. Myopia control in children', 'https://doi.org/10.1002/14651858.CD014758'],
  pvd: ['Hollands et al. Acute-onset floaters and flashes. JAMA 2009', 'https://pubmed.ncbi.nlm.nih.gov/19934426/'],
  kera: ['KERALINK randomised trial. Ophthalmology 2021', 'https://pubmed.ncbi.nlm.nih.gov/33892046/'],
  pedig: ['Holmes et al. Effect of age on response to amblyopia treatment (PEDIG). 2011', 'https://pmc.ncbi.nlm.nih.gov/articles/pmid/21746970'],
  mach: ['Machado et al. Physiologically based model of colour vision deficiency. IEEE TVCG 2009', 'https://doi.org/10.1109/TVCG.2009.113'],
  jones: ['Jones et al. Seeing other perspectives: simulated impairment. npj Digital Medicine 2020', 'https://doi.org/10.1038/s41746-020-0242-6']
};

/* stages: [slider stop label, one plain sentence]
   futures: w = with care, n = left alone, each maps years 0-1 to severity. Illustration only. */
const C = [
{ id: 'cataract', name: 'Cataract', age: 'Older adults', words: 'cloudy hazy glare night driving halos lens yellow',
  line: 'Like looking through a window that never gets clean.', scenes: ['night', 'face', 'kitchen', 'street'], thumb: 'face',
  stages: [['Early', 'Headlights start to bother you. Whites look a little cream.'], ['Moderate', 'Glare spreads. Faces fade in poor light.'], ['Advanced', 'Fog and yellow, all day. The person at the roadside is gone.']],
  acts: ['Tell us if night driving feels harder', 'Wear sunglasses outdoors', 'Keep your yearly eye exam'], urgent: 'Sudden loss of vision, or a red, painful eye.',
  futures: { years: 6, w: ['With surgery', y => y < .18 ? { f: .5 + y } : { p: { acc: .3 } }, 'The cloudy lens is replaced with a clear one.'], n: ['Left alone', y => .5 + y * .5, 'The lens keeps clouding. New glasses stop helping.'] },
  optT: 'Which new lens fits your life?', optScenes: ['night', 'phone', 'face'], optNow: ['Today, with the cataract', t => fx.cataract(Math.max(t, .45))],
  options: [
    { n: 'Standard lens', g: 'Clear far away. Reading glasses up close.', up: 'Cleanest night vision', dn: 'Glasses for reading', p: () => ({ acc: .3 }) },
    { n: 'Toric lens', g: 'Standard lens that also corrects astigmatism.', up: 'Sharper distance if you have astigmatism', dn: 'Glasses for reading', p: () => ({ acc: .3 }) },
    { n: 'Standard lens, astigmatism not corrected', g: 'What 1.5 D of leftover astigmatism looks like.', up: 'Glasses can fix it', dn: 'Distance glasses too', p: () => ({ acc: .3, cyl: -1.5, sph: .75, axis: 180 }) },
    { n: 'Extended-focus lens', g: 'Far and arm’s length. Small print may need help.', up: 'Phone and dashboard, often without glasses', dn: 'Some glare at night', p: () => ({ acc: 1.6, halo: .14, star: .16, fade: .05 }) },
    { n: 'Multifocal lens', g: 'Far and near, with the least need for glasses.', up: 'Reading without glasses, most of the time', dn: 'More halos and glare at night', p: () => ({ acc: 2.7, rings: .55, halo: .12, fade: .1 }) } ],
  story: [[0, 'face', 'You know this face by heart.'], [.3, 'face', 'It happens slowly. Colors turn a little yellow. You blame the lighting.'], [.55, 'night', 'Then one night, the headlights bloom.'], [.95, 'night', 'Someone is standing on the right. Can you see them?'], ['clear', 'night', 'A new lens can clear the fog. Most people are home the same day.'], ['clear', 'face', 'And there she is.']],
  study: { mech: 'Lens protein aggregation raises forward scatter (veiling glare) and short-wavelength absorption. Nuclear change adds a myopic shift.', signs: ['Nuclear, cortical or posterior subcapsular opacity', 'Glare acuity worse than Snellen suggests', 'Myopic shift: “second sight”'], pearl: 'Ask about night driving, not just the chart. Crash rates among drivers fell about 9% in the year after first-eye surgery; an association, not proof of cause.' }, src: ['crash', 'iol', 'khan'] },

{ id: 'glaucoma', name: 'Glaucoma', age: 'Adults over 40', words: 'halos pressure drops side vision tunnel nerve',
  line: 'You don’t see darkness. You just don’t notice what’s missing.', scenes: ['street', 'stairs', 'family', 'night'], thumb: 'street',
  stages: [['Early', 'Nothing feels wrong. That is the danger.'], ['Moderate', 'Pieces go missing. Your brain quietly fills them in.'], ['Advanced', 'A small island of sight is left. Look for the child on the bike.']],
  reveal: 'What’s missing?', acts: ['Use your drops every day, even when you feel fine', 'Refill before you run out', 'Come back for every pressure check', 'Tell your brothers, sisters and children to get checked'], urgent: 'Severe eye pain, a red eye, halos, or nausea with blurred vision.', drops: true,
  futures: { years: 8, w: ['Treated every day', y => .22 + y * .07, 'Sight already lost stays lost. The rest is protected.'], n: ['Drops often missed', y => .22 + y * .62, 'Loss creeps in from the side, with no pain and no warning.'] },
  optT: 'Ways to protect what’s left', optScenes: ['street', 'stairs', 'family'], optNow: ['In 8 years, drops often missed', () => fx.glaucoma(.84)], optLeftNote: 'in 8 years',
  options: [
    { n: 'Daily drops', g: 'Lower pressure, every single day.', up: 'Works well when used every day', dn: 'Easy to forget; can sting or redden', p: () => fx.glaucoma(.3) },
    { n: 'Laser first (SLT)', g: 'A few minutes in the clinic. Can be repeated.', up: 'Many people need no drops for years', dn: 'Effect can wear off', p: () => fx.glaucoma(.27) },
    { n: 'Surgery', g: 'When drops and laser aren’t enough.', up: 'Biggest pressure drop', dn: 'Recovery time and surgical risks', p: () => fx.glaucoma(.32) } ],
  story: [[0, 'street', 'A quiet street. A father and child, out for a ride.'], [.22, 'street', 'This is early glaucoma. Notice anything? Most people don’t.'], [.55, 'street', 'Your brain fills the gaps. The street still looks whole.'], [.9, 'street', 'So where is the child?'], ['reveal', 'street', 'Still there. You just never knew they were missing.'], [.22, 'street', 'What’s lost can’t come back. What’s left can be protected, one drop at a time.']],
  study: { mech: 'Retinal ganglion cell loss at the lamina cribrosa. Defects follow the nerve-fibre layer: nasal step, arcuate, then a central and temporal island.', signs: ['Cup-to-disc asymmetry, notching, disc haemorrhage', 'RNFL thinning on OCT', 'Defects respect the horizontal midline'], pearl: 'In Crabb’s study of 50 patients, none chose the black-tunnel picture. Blur and missing parts were the common descriptions, and about a quarter noticed nothing.' }, src: ['crabb', 'cigts', 'light', 'light6'] },

{ id: 'amd', name: 'Macular degeneration', short: 'Macular degeneration', age: 'Adults over 55', words: 'amd macula central vision wavy lines drusen',
  line: 'The one thing you look at is the thing you can’t see.', scenes: ['face', 'book', 'family', 'grocery'], thumb: 'face',
  variants: [['dry', 'Dry'], ['wet', 'Wet']],
  stages: [['Early', 'Reading needs more light. Words drop out.'], ['Intermediate', 'Straight lines bend. Faces blur in the middle.'], ['Late', 'Look at her face and it disappears. Look away and it returns.']],
  acts: ['Check a grid with each eye, every day', 'Ask if AREDS2 vitamins are right for you', 'If you smoke, stopping helps your eyes', 'Never skip an injection visit'], urgent: 'Straight lines suddenly look wavy, or a new dark spot appears.',
  futures: { years: 5, variant: 'wet', w: ['Injections on schedule', y => .3 + y * .08, 'Treatment started early holds the line for many people.'], n: ['Injections missed', y => .3 + y * .66, 'Leaking vessels scar the center of sight.'] },
  optT: 'What can be done', optScenes: ['face', 'book', 'family'], optNow: ['Late stage, no treatment', () => fx.amd(1, 'wet')],
  options: [
    { n: 'Injections, on schedule', g: 'For wet AMD. Quiets the leaking vessels.', up: 'Best chance to keep reading vision', dn: 'Regular visits, for the long run', p: () => fx.amd(.34, 'wet') },
    { n: 'AREDS2 vitamins', g: 'For intermediate dry AMD.', up: 'About 25% lower risk of advanced AMD', dn: 'Does not help early AMD or restore sight', p: () => fx.amd(.42, 'dry') },
    { n: 'Looking around the blur', g: 'Low-vision training: use the sight beside the gap.', up: 'Faces and print, found again', dn: 'Takes practice', p: () => fx.amd(.9, 'dry'), gaze: [.56, .62] } ],
  story: [[0, 'face', 'Look right at her. Remember this.'], [.3, 'book', 'First, words go missing. You hold the page closer to the lamp.'], [.55, 'book', 'Lines begin to bend.'], [.95, 'face', 'Then you look at her, and her face is gone.'], [.95, 'face', 'You can see her sweater. The kitchen. Everything but her.'], [.25, 'face', 'Checking each eye, every day, is how you catch it in time.']],
  study: { mech: 'RPE and photoreceptor loss (geographic atrophy) or VEGF-driven neovascularisation with exudation. Loss is foveal; metamorphopsia reflects photoreceptor displacement.', signs: ['Drusen above 125 µm, pigment change', 'Subretinal or intraretinal fluid on OCT', 'New metamorphopsia: same-week referral'], pearl: 'People with dry AMD rarely describe a black spot. Blur, missing parts and distortion are closer to what they report.' }, src: ['taylor', 'areds'] },

{ id: 'dr', name: 'Diabetic eye disease', age: 'Anyone with diabetes', words: 'diabetes diabetic retinopathy sugar blood spots',
  line: 'It can feel perfectly fine, until the day it doesn’t.', scenes: ['kitchen', 'grocery', 'book', 'family'], thumb: 'kitchen',
  variants: [['all', 'Spots and bleeding'], ['swelling', 'Macular swelling']],
  stages: [['Mild', 'Often no symptoms at all. Only an exam can find it.'], ['Moderate', 'Patches fade in and out. Reading softens.'], ['Severe', 'A bleed. Dark strands drift across everything.']],
  acts: ['Have a dilated eye exam every year', 'Keep blood sugar, pressure and cholesterol in range', 'Take your medicines as prescribed', 'Don’t wait for symptoms'], urgent: 'A sudden shower of spots, a red haze, or a curtain over your sight.',
  futures: { years: 7, w: ['Found early, treated', y => .16 + y * .1, 'Sight can be protected when it is caught in time.'], n: ['Exams skipped', y => .16 + y * .84, 'New, fragile vessels grow. Then they bleed.'] },
  optT: 'What treatment protects', optScenes: ['kitchen', 'book', 'grocery'], optNow: ['Severe, untreated', () => fx.dr(1)],
  options: [
    { n: 'Injections', g: 'Reduce swelling and shrink fragile vessels.', up: 'Can improve reading vision', dn: 'Repeat visits; missed visits carry risk', p: () => fx.dr(.22) },
    { n: 'Laser', g: 'Seals leaks and prevents bleeding.', up: 'Lasting effect from few sessions', dn: 'Can reduce side and night vision', p: () => ({ ...fx.dr(.26), night: .35 }) },
    { n: 'Sugar and pressure in range', g: 'The treatment that happens at home.', up: 'Slows damage in every small vessel', dn: 'Every day counts', p: () => fx.dr(.14) } ],
  story: [[0, 'kitchen', 'An ordinary morning. Everything looks fine.'], [.2, 'kitchen', 'Diabetes can be harming your eyes right now, and you would feel nothing.'], [.6, 'book', 'Then patches start to fade.'], [1, 'kitchen', 'One morning, it bleeds.'], [.15, 'kitchen', 'Caught early, up to ninety-five percent of severe loss can be prevented.'], [0, 'family', 'One exam a year. That’s the whole secret.']],
  study: { mech: 'Capillary closure and leakage; ischaemia drives VEGF and neovascularisation. Macular oedema can occur at any stage.', signs: ['Microaneurysms, haemorrhages, cotton-wool spots', '4-2-1 rule for severe NPDR', 'NVD, NVE, vitreous haemorrhage'], pearl: 'Good acuity rules nothing out. Grade the retina, not the symptoms.' }, src: ['neidr'] },

{ id: 'dryeye', name: 'Dry eye', age: 'Any age', words: 'burning gritty watery screen blink tears meibomian',
  line: 'Clear, blink, blurry. Clear, blink, blurry.', scenes: ['phone', 'night', 'book', 'face'], thumb: 'phone',
  stages: [['Mild', 'Watch it: sharp after a blink, then it slips.'], ['Moderate', 'The clear moments get shorter.'], ['Severe', 'Blur between nearly every blink. Lights flare.']],
  acts: ['Look away from screens every 20 minutes', 'Warm compress on closed lids, daily', 'Preservative-free tears before it feels bad', 'Blink all the way closed'], urgent: 'Strong pain, light sensitivity, or vision that doesn’t clear with a blink.',
  futures: { years: 3, w: ['Daily care', y => .5 - y * .36, 'Steady care brings back longer clear spells.'], n: ['Left alone', y => .5 + y * .4, 'Lid glands can shrink, and they don’t grow back.'] },
  optT: 'Build your care plan', optScenes: ['phone', 'night', 'book'], optNow: ['Today, no treatment', t => fx.dryeye(Math.max(.6, t))],
  options: [
    { n: 'Artificial tears', g: 'Relief for an hour or so at a time.', up: 'Easy, no prescription', dn: 'Doesn’t treat the cause', p: () => fx.dryeye(.32) },
    { n: 'Warm compress and lid care', g: 'Melts the oil that keeps tears in place.', up: 'Treats the usual cause at home', dn: 'Only works if you keep going', p: () => ({ acc: 4, tear: .3 }) },
    { n: 'Prescription drops', g: 'Calm the inflammation behind it.', up: 'Longer clear spells', dn: 'Can take weeks to months; may sting', p: () => ({ acc: 4, tear: .2 }) },
    { n: 'In-office treatment', g: 'Heat for the oil glands, or tiny plugs that keep tears in.', up: 'Goes further than home care', dn: 'May need repeating; often not covered', p: () => ({ acc: 4, tear: .15 }) } ],
  story: [[0, 'phone', 'A message from Emma.'], [.35, 'phone', 'You read the first line. Then it slips.'], [.7, 'phone', 'Blink. Clear. Gone again.'], [.9, 'night', 'At night, the lights smear.'], [.15, 'phone', 'It isn’t just annoying, and it isn’t just age. It can be treated.']],
  study: { mech: 'Tear-film instability and hyperosmolarity; most cases have an evaporative, meibomian component. Break-up between blinks scatters light and adds aberration.', signs: ['Tear break-up time under 10 seconds', 'Staining, meibomian gland dropout', 'Fluctuating acuity that clears with a blink'], pearl: 'Treat the surface before measuring for cataract surgery. An unstable film shifts keratometry.' }, src: ['jones'] },

{ id: 'presbyopia', name: 'Presbyopia', age: 'Everyone after 40', words: 'reading glasses arms length near menu bifocal progressive',
  line: 'Your arms didn’t get shorter. Your lens got stiffer.', scenes: ['phone', 'book', 'dinner', 'kitchen'], thumb: 'phone',
  stages: [['Early 40s', 'Small print needs better light.'], ['Early 50s', 'The phone moves farther and farther away.'], ['60 and over', 'Far is clear. Near is gone.']],
  acts: ['Don’t strain. Get the right prescription', 'Hold print in good light', 'Have a full eye exam, not just drugstore readers'], urgent: 'Sudden trouble focusing, double vision, or a drooping lid.',
  optT: 'Ways to read again', optScenes: ['phone', 'book', 'night'], optNow: ['No glasses', t => fx.presbyopia(Math.max(.6, t))],
  options: [
    { n: 'Progressive glasses', g: 'Far through the top, near through the bottom.', up: 'One pair for everything', dn: 'A week or two to get used to', p: () => ({ acc: 3 }) },
    { n: 'Reading glasses', g: 'Sharp up close. Look up and the distance blurs.', up: 'Simple and low cost', dn: 'On, off, on, off', p: () => ({ acc: .35, sph: -2.25 }) },
    { n: 'Multifocal contacts', g: 'Near and far without frames.', up: 'Freedom from glasses', dn: 'Slightly softer, some glow at night', p: () => ({ acc: 2.4, rings: .35, fade: .14 }) } ],
  story: [[0, 'phone', 'Emma has news.'], [.5, 'phone', 'You move the phone back. And back.'], [1, 'phone', 'The street is perfectly clear. The words are gone.'], ['clear', 'phone', 'The right lenses, and there it is. She got the part.']],
  study: { mech: 'Loss of accommodative amplitude as the lens stiffens. The simulation blurs only what lies closer than the remaining focusing power can reach.', signs: ['Receding near point', 'Near add rises with age', 'Latent hyperopes present earlier'], pearl: 'Match the add to the working distance, not the birthday.' }, src: [] },

{ id: 'myopia', name: 'Nearsightedness', short: 'Nearsightedness', age: 'Children and adults', words: 'myopia short sighted far blurry board child',
  line: 'Everything past arm’s length turns to watercolor.', scenes: ['school', 'phone', 'street', 'night'], thumb: 'school',
  stages: [['Low, −0.75', 'The board goes soft from the back row.'], ['Medium, −3.50', 'Faces blur across a room.'], ['High, −6.50', 'Clear only a few inches from the eye.']],
  acts: ['Get outside for about two hours a day', 'Take breaks from close work', 'Have the prescription checked every year', 'Ask about slowing it down while your child is growing'], urgent: 'New floaters, flashes, or a shadow at the side.',
  futures: { years: 8, scene: 'school', w: ['With myopia control', y => ({ p: { sph: -(1 + y * 2), acc: 8 } }), 'Growth slows. A milder prescription for life.'], n: ['Glasses only', y => ({ p: { sph: -(1 + y * 4), acc: 8 } }), 'Glasses sharpen the board. They don’t slow the eye.'], note: 'Your child’s sight without glasses, from about −1.00. How much treatment slows growth varies, and long-term benefit is still being studied.' },
  optT: 'Slowing it down', optScenes: ['school', 'street', 'night'], optNow: ['Age 16, glasses only: about −5.00', () => ({ sph: -5, acc: 8 })],
  options: [
    { n: 'Myopia-control glasses', g: 'Look ordinary. Special optics at the edge.', up: 'Easiest place to start', dn: 'Must be worn all day', p: () => ({ sph: -3, acc: 8 }) },
    { n: 'Daytime control contacts', g: 'Soft lenses, new pair every day.', up: 'Good for sport', dn: 'Small infection risk; careful hands', p: () => ({ sph: -3, acc: 8 }) },
    { n: 'Overnight lenses', g: 'Worn asleep. Clear days without glasses.', up: 'Glasses-free days', dn: 'Infection risk; strict cleaning', p: () => ({ sph: -3, acc: 8 }) },
    { n: 'Low-dose atropine drops', g: 'One drop at bedtime.', up: 'Nothing to wear', dn: 'Results vary by dose; still needs glasses', p: () => ({ sph: -3.4, acc: 8 }) } ],
  story: [[0, 'school', 'Good morning! There’s a spelling test today.'], [.15, 'school', 'From the back row, the board is starting to go.'], [.5, 'school', 'She doesn’t complain. She thinks everyone sees this way.'], [1, 'school', 'Each year, a little more.'], ['clear', 'school', 'Glasses bring it back today. Treatment can help slow what comes next.']],
  study: { mech: 'Usually axial elongation. The blur here is geometric: defocus in dioptres × pupil diameter, using each object’s distance.', signs: ['Axial length growth is the metric to follow', 'Cycloplegic refraction in children', 'Dilated periphery in high myopia'], pearl: 'Each dioptre matters. Risk of myopic maculopathy, detachment and glaucoma rises with the final prescription.' }, src: ['myop'] },

{ id: 'astigmatism', name: 'Astigmatism', age: 'Any age', words: 'streaks lights cylinder toric stretched',
  line: 'Lights grow streaks. Letters grow shadows.', scenes: ['night', 'school', 'grocery', 'phone'], thumb: 'night',
  variants: [['with', 'With the rule'], ['against', 'Against the rule'], ['oblique', 'Oblique']], variantsPro: true,
  stages: [['Low, 0.75', 'Street lights look slightly smeared.'], ['Medium, 2.50', 'Blur pulls in one direction.'], ['High, 4.25', 'Every light becomes a line.']],
  acts: ['Wear your full correction for night driving', 'Mention headaches or eye strain', 'Recheck every one to two years'], urgent: 'Vision that changes quickly, or a prescription that keeps climbing.',
  optT: 'Sharpen it up', optScenes: ['night', 'school', 'phone'], optNow: ['No correction', t => fx.astigmatism(Math.max(.5, t), 'with')],
  options: [
    { n: 'Glasses with cylinder', g: 'The simplest full fix.', up: 'Crisp, easy to update', dn: 'New strong lenses can feel tilted at first', p: () => ({ acc: 6 }) },
    { n: 'Toric contacts', g: 'Weighted to sit the right way up.', up: 'Wide view, no frames', dn: 'Can blur briefly if they rotate', p: () => ({ acc: 6, cyl: -.4, sph: .2, axis: 180 }) },
    { n: 'Round contacts, no toric', g: 'Fixes near or far sight, not the astigmatism.', up: 'Cheaper', dn: 'Streaks stay', p: t => ({ ...fx.astigmatism(Math.max(.5, t), 'with') }) } ],
  story: [[0, 'night', 'A clear night. A car, a street light, someone at the roadside.'], [.35, 'night', 'With astigmatism, each light stretches.'], [.9, 'night', 'The whole road smears the same way.'], ['clear', 'night', 'The right lenses pull every line back to a point.']],
  study: { mech: 'Different power in two meridians forms Sturm’s conoid. The simulator blurs each lamp and object with the true elliptical footprint for the axis chosen.', signs: ['With the rule: axis near 180', 'Against the rule: axis near 90', 'Irregular or rising: map the cornea'], pearl: 'Leftover cylinder is a common reason for disappointment after cataract surgery.' }, src: [] },

{ id: 'hyperopia', name: 'Farsightedness', short: 'Farsightedness', age: 'Children and adults', words: 'hyperopia long sighted near headache',
  line: 'You can force it clear. The headache is the price.', scenes: ['phone', 'book', 'school', 'kitchen'], thumb: 'book',
  stages: [['Low, +1.50', 'Near work tires your eyes.'], ['Medium, +3.75', 'Near is blurred. Far takes effort.'], ['High, +6.00', 'Nothing is easy, near or far.']],
  acts: ['Bring children for a full exam, not just a screening', 'Mention headaches after reading', 'Wear glasses for as long as prescribed'], urgent: 'An eye that turns in, or a painful red eye with halos.',
  optT: 'Take the strain off', optScenes: ['phone', 'book', 'school'], optNow: ['No glasses', t => fx.hyperopia(Math.max(.4, t))],
  options: [
    { n: 'Glasses', g: 'Do the focusing for you.', up: 'Clear without effort', dn: 'May feel odd at first', p: () => ({ acc: 6 }) },
    { n: 'Contact lenses', g: 'The same help without frames.', up: 'Wide, natural view', dn: 'Daily care', p: () => ({ acc: 6 }) } ],
  story: [[0, 'book', 'A good book and a free afternoon.'], [.3, 'book', 'Your eyes work hard to hold the page.'], [.85, 'book', 'Then they let go.'], ['clear', 'book', 'Glasses do the work, so your eyes don’t have to.']],
  study: { mech: 'Image plane behind the retina. Accommodation can mask it; the simulation subtracts focusing power before blurring.', signs: ['Cycloplegic refraction reveals the latent part', 'Accommodative esotropia in children', 'Shallow angles in older hyperopes'], pearl: 'A child who passes a distance chart can still carry high plus.' }, src: [] },

{ id: 'pvd', name: 'Floaters and flashes', age: 'Usually over 50', words: 'pvd vitreous detachment spots cobweb flash retina tear curtain',
  line: 'A speck that moves when you try to look at it.', scenes: ['snow', 'sky', 'book', 'face'], thumb: 'snow',
  stages: [['Floaters', 'Cobwebs that drift, then lag behind your gaze.'], ['Flashes', 'Lightning at the edge. Something is pulling.'], ['Curtain', 'A shadow moving in. This is an emergency.']],
  acts: ['Call us the same day for new floaters or flashes', 'Cover one eye, then the other, to check for a shadow', 'Keep the follow-up, even if it settles down'], urgent: 'A sudden shower of floaters, new flashes, or a curtain. Don’t wait until tomorrow.',
  futures: { years: 2, unit: 'weeks', span: 6, w: ['Checked the same day', y => ({ p: { acc: 4, float: .95 - y * .55, flash: Math.max(0, .5 - y * 1.6) } }), 'A tear can often be sealed in the office before it spreads.'], n: ['Tear not found', y => .42 + y * .58, 'Fluid slips behind the retina and lifts it away.'] },
  story: [[0, 'snow', 'A bright day.'], [.15, 'snow', 'Then something drifts by. Look at it, and it slides away.'], [.5, 'snow', 'Now a flash, at the very edge.'], [1, 'snow', 'If a curtain moves in, the retina is lifting off.'], [.12, 'snow', 'Most floaters are harmless. Only an exam can tell. New ones mean: call today.']],
  study: { mech: 'Vitreous liquefies and separates from the retina. Traction at firm attachments produces photopsia and can tear the retina.', signs: ['Weiss ring', 'Pigment in the anterior vitreous (Shafer’s sign)', 'Scleral-depressed exam of the periphery'], pearl: 'Among people referred with new flashes or floaters, about 14% had a retinal tear. Reduced vision or blood makes it more likely.' }, src: ['pvd'] },

{ id: 'amblyopia', name: 'Lazy eye', age: 'Children', words: 'amblyopia patch child crowded turn',
  line: 'The eye is fine. The brain stopped listening to it.', scenes: ['school', 'book', 'face', 'grocery'], thumb: 'school',
  stages: [['Mild', 'Letters jostle when they sit close together.'], ['Moderate', 'Detail scrambles, even with glasses on.'], ['Severe', 'This eye sees shapes, not words.']], stageNote: 'Seen through the weaker eye, with the other covered.',
  acts: ['Patch for the hours prescribed, every day', 'Make patch time play time', 'Wear glasses all day', 'Keep going until we say stop'], urgent: 'A white glow in the pupil, or an eye that suddenly turns.',
  futures: { years: 1, unit: 'months', span: 12, w: ['Patching done', y => .62 - y * .5, 'The brain learns to use the eye again.'], n: ['Patching skipped', y => .62 + y * .08, 'The window narrows with age.'] },
  optT: 'Waking the eye up', optScenes: ['school', 'book', 'face'], optNow: ['Weaker eye, untreated', () => fx.amblyopia(.66)],
  options: [
    { n: 'Glasses alone', g: 'The first step for many children.', up: 'Sometimes enough', dn: 'Many still need more', p: () => fx.amblyopia(.4) },
    { n: 'Patching', g: 'Covers the strong eye for a few hours a day.', up: 'Proven, no medicine', dn: 'Takes family teamwork', p: () => fx.amblyopia(.12) },
    { n: 'Atropine drops', g: 'Blur the strong eye instead of covering it.', up: 'Works about as well as patching', dn: 'Light sensitivity in that eye', p: () => fx.amblyopia(.14) } ],
  story: [[0, 'school', 'This is her stronger eye. All is well.'], [.45, 'school', 'Now cover it. This is the other one.'], [.8, 'school', 'It isn’t simply blurry. The letters won’t hold still.'], [.1, 'school', 'Patching teaches the brain to listen again. Younger is easier, and older children can still improve.']],
  study: { mech: 'Cortical under-development from strabismus, anisometropia or deprivation. Crowding and positional uncertainty exceed what defocus explains.', signs: ['Interocular difference of two lines or more', 'Worse on crowded than single optotypes', 'Neutral density filter helps separate organic loss'], pearl: 'Response is best before seven, yet many 7 to 12 year olds still gain lines.' }, src: ['pedig'] },

{ id: 'cvd', name: 'Color blindness', age: 'From birth, mostly boys', words: 'colour color blind red green deutan protan',
  line: 'The world isn’t gray. Some colors just refuse to separate.', scenes: ['grocery', 'street', 'family', 'book'], thumb: 'grocery',
  variants: [['deutan', 'Green-weak'], ['protan', 'Red-weak'], ['tritan', 'Blue-weak']],
  stages: [['Mild', 'Some shades are easy to mix up.'], ['Moderate', 'Ripe and unripe look alike.'], ['Strong', 'Red and green become one family.']],
  acts: ['Tell teachers early', 'Label with words and shapes, not only color', 'Check rules for driving, flying and electrical work'], urgent: 'Colors that fade suddenly, or in one eye. That isn’t color blindness.',
  story: [[0, 'grocery', 'Pick a red pepper.'], [.5, 'grocery', 'Now try again.'], [1, 'grocery', 'This is what one boy in twelve sees, more or less.'], [1, 'street', 'Not gray. Just fewer colors to go on.'], ['clear', 'street', 'It isn’t harmful. Knowing early makes school and safety easier.']],
  study: { mech: 'Missing or shifted L, M or S cone pigment. Uses the Machado (2009) model in linear light.', signs: ['Ishihara screens red-green only', 'Tritan loss: suspect acquired disease', 'Anomaloscope for classification'], pearl: 'Acquired colour loss in one eye points to optic nerve or macula.' }, src: ['mach'] },

{ id: 'keratoconus', name: 'Keratoconus', age: 'Teens and young adults', words: 'halos glare cornea cone ghost double crosslinking rubbing',
  line: 'One moon becomes five.', scenes: ['night', 'phone', 'school', 'face'], thumb: 'night',
  stages: [['Early', 'New glasses, yet still a faint double.'], ['Moderate', 'Ghosts trail every letter and light.'], ['Advanced', 'Several overlapping worlds.']],
  acts: ['Stop rubbing your eyes', 'Treat allergies that make them itch', 'Get a cornea scan if glasses keep changing', 'Ask about crosslinking early'], urgent: 'Sudden clouding, pain and light sensitivity.',
  futures: { years: 5, w: ['Crosslinked early', y => .3 + y * .03, 'The cornea is stiffened to hold its shape.'], n: ['Left alone', y => .3 + y * .6, 'In young people it often keeps getting steeper.'] },
  optT: 'Hold it, then sharpen it', optScenes: ['night', 'phone', 'face'], optNow: ['Progressed, untreated', () => fx.keratoconus(.9)],
  options: [
    { n: 'Crosslinking', g: 'Light and vitamin drops stiffen the cornea.', up: 'Stops or slows it for most', dn: 'Sore for days; protects more than it improves', p: () => fx.keratoconus(.3) },
    { n: 'Scleral lenses', g: 'A smooth dome over the uneven surface.', up: 'Often the sharpest vision', dn: 'Takes learning and daily care', p: () => ({ acc: 8, ghost: .05, star: .08 }) },
    { n: 'Glasses only', g: 'Can’t follow an uneven surface.', up: 'Fine very early on', dn: 'Ghosts stay', p: () => ({ ...fx.keratoconus(.72), sph: 0, cyl: 0 }) } ],
  story: [[0, 'night', 'One car. Two headlights.'], [.35, 'night', 'Then a faint copy, and another.'], [.85, 'night', 'How many cars is that?'], [.85, 'phone', 'Every message, written five times.'], [.3, 'phone', 'Caught early, crosslinking can hold the cornea still.']],
  study: { mech: 'Stromal thinning and cone formation. Vertical coma dominates, giving directional ghosting rather than plain blur.', signs: ['Scissoring reflex', 'Inferior steepening, thinnest point displaced', 'Fleischer ring, Vogt striae'], pearl: 'In KERALINK (ages 10 to 16) progression occurred in 7% after crosslinking and 43% with standard care at 18 months.' }, src: ['kera'] },

{ id: 'rp', name: 'Retinitis pigmentosa', age: 'Often begins in youth', words: 'rp night blindness tunnel inherited gene rods',
  line: 'First you lose the night. Then the edges.', scenes: ['night', 'dinner', 'stairs', 'family'], thumb: 'dinner',
  stages: [['Early', 'Dim rooms take too long to appear.'], ['Moderate', 'A ring goes missing. You bump into things.'], ['Advanced', 'A narrow window. The center can stay clear for years.']], reveal: 'What’s missing?',
  acts: ['Ask about genetic testing', 'Start orientation and cane training early', 'Add light to stairs and hallways', 'Ask before taking vitamin A'], urgent: 'A sudden change in your central vision.',
  optT: 'Living well with it', optScenes: ['dinner', 'stairs', 'family'], optNow: ['Without support', () => fx.rp(.72)],
  options: [
    { n: 'More light', g: 'Bright, even lighting at home.', up: 'Often helps right away', dn: 'Doesn’t change the disease', p: () => ({ ...fx.rp(.72), night: .12, fade: .08 }) },
    { n: 'Scanning training', g: 'Learn to sweep the scene and build the whole picture.', up: 'Fewer trips and bumps', dn: 'Takes practice', p: () => fx.rp(.72), gaze: 'scan' },
    { n: 'Gene therapy', g: 'Approved for one gene, RPE65. Others are in trials.', up: 'Can improve sight in dim light', dn: 'Only for people with that gene', p: () => fx.rp(.42) } ],
  story: [[0, 'dinner', 'You’re meeting friends for dinner.'], [.35, 'dinner', 'Your eyes never adjust to the room.'], [.7, 'dinner', 'You find the table by voice.'], [1, 'family', 'In time, a window is left. You learn to move it.'], [.6, 'family', 'There is no cure for most types yet. There is a lot of help, and you won’t do this alone.']],
  study: { mech: 'Rod-first photoreceptor dystrophy; more than 80 genes. Mid-peripheral ring scotoma widens both ways.', signs: ['Bone-spicule pigment, attenuated vessels, waxy disc', 'Reduced or absent rod ERG', 'Treatable cystoid macular oedema and cataract'], pearl: 'A new central drop is often oedema or cataract. Both can be treated.' }, src: ['jones'] },

{ id: 'xlrs', name: 'Retinoschisis (XLRS)', short: 'Juvenile retinoschisis', age: 'Boys, from childhood', words: 'xlrs juvenile retinoschisis split inherited',
  line: 'The center of his sight has tiny splits in it.', scenes: ['school', 'face', 'book', 'family'], thumb: 'book',
  stages: [['Mild', 'He sits closer to the board. Glasses don’t fix it.'], ['Moderate', 'The middle breaks into spokes and blur.'], ['Severe', 'Center scrambled, patches lost at the side.']],
  acts: ['Avoid contact sports; ask which are safe', 'Set up large print and front-row seating', 'Keep every retina check', 'Ask about genetic counseling for the family'], urgent: 'Sudden floaters, a shadow, or a drop in sight after a knock.',
  story: [[0, 'school', 'He says he can’t read the board.'], [.35, 'school', 'Glasses don’t fix it. It’s in the retina.'], [.8, 'school', 'The center splits, like cracked glass.'], [.35, 'school', 'Large print. A front-row seat. Safe sports. Small changes keep him learning.']],
  study: { mech: 'RS1 variants weaken retinal adhesion, producing foveal schisis cavities and sometimes peripheral schisis.', signs: ['Spoke-wheel folds at the fovea', 'Cystic cavities on OCT', 'Electronegative ERG'], pearl: 'Consider it in a boy with unexplained reduced acuity. Carbonic anhydrase inhibitors may shrink cavities.' }, src: [] }
];

const QUIZ = ['glaucoma', 'cataract', 'amd', 'keratoconus', 'dr', 'rp', 'astigmatism', 'presbyopia', 'pvd', 'cvd', 'myopia', 'dryeye'];
window.DATA = { SCENES, C, fx, SRC, CLEAR, OLD, QUIZ, by: id => C.find(c => c.id === id) };
})();
