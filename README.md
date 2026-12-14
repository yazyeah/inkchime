# Inkchime

**A postcard you can play.** Drop in a piano recording and watch it draw an orbit. Go the other way with a skyline from a walk. Send the drawing as a hand-cranked music box and hear the river a friend draws in reply.

![The cobalt music box under a mountain and a river drawn in starlight](submission/cover.jpg)

Built for the AWS Amplify Your Ideas Competition · **Personal Expression** · `#personal-expression`

[Piano recording](examples/Trailhead.wav) · [MIDI score](examples/Trailhead.mid) · [How we used AWS Agent Toolkit](submission/toolkit-evidence.md) · [Verification output](submission/toolkit-verification.txt) · [Printable example](examples/Inkchime-strip.pdf) · [Tilted test image](examples/angled-strip.jpg)

## Play in a minute

Use Node.js 22 or newer and npm. The app needs no keys, account, database or remote API.

```sh
npm ci
npm test
npm start
```

Open [the local studio](http://127.0.0.1:4173/). English and simplified Chinese are built in. To build a standalone copy, run `npm run portable`. Open `submission/Inkchime.html` in a current browser. Open `Paint-Trailhead.html` to try the film’s piano recording with the internet disconnected. The files `Open-a-letter.html` and `Hear-the-duet.html`, contain the scores from the film. Local files can save gifts. HTTP and HTTPS deployments can also copy a link.

| Try this | What to look for |
| --- | --- |
| [**Try Trailhead**](http://127.0.0.1:4173/?paint=trailhead) or **Paint a song** → **Open music** | Watch the piano draw an orbit. Switch between Peaks, Tide, Bloom and Orbit as it plays. Tap a bright note, then the red stamp. Compare **Hear box** with the recording, save a 4096 × 2176 image or choose **Use in box**. |
| **Photo** → use the mountain skyline | Tap the image to steer the gold line. Compare the 32 and 64 step grids on the untouched sample. The ridge goes from 13 to 19 playable pins on the same 16 beats. |
| **Inside** → select a pin → ¼ speed | Inspect a frequency and a steel tine. Turn the red handle or drag the drum upward. Back-winding is silent. Drag the case to orbit. |
| **How it works** → **Try a letter** | Touch or pull an edge. Try all four corners in any order. With the seal focused, keys 1–4 play the corners. Open the wax seal. |
| **Draw a reply** | Add a river in the second color. Listen to Original, Reply and Duet. The first drawing stays protected. |
| Tap a star on the case, use the star button or press **N** | Watch the score light up in the sky. Escape returns to daylight. |
| **Export** → **Read a printed strip** | Choose [angled-strip.jpg](examples/angled-strip.jpg). The reader should find **52 notes at 84 BPM**. Use the tune or undo to return. |

![Studio showing an editable sketch, mechanical instrument and transport](examples/studio.jpg)

## How a song draws a picture

![Four prints of the same Trailhead recording, showing the mountain, wave, meadow and star paths](examples/brushes.jpg)

Open a browser-supported recording such as MP3 or WAV, drop a file onto the desk, or select a MIDI file. A melody with a clear lead works best. For longer pieces choose the full song for an overview or slide a 16-beat window to a favorite phrase. Playback can follow the recording while the drawing grows. The box always plays a 16-beat interpretation.

- [Audio analysis](src/melody.mjs) estimates pitch, attacks, energy, brightness and pulse from a 16 kHz listening copy. The original file provides stereo playback. [MIDI parsing](src/midi.mjs) reads type 0 and 1 event timing directly and uses synthesized tones to audition the notes. Mixed recordings, percussion and overlapping voices can give ambiguous pitches.
- [Four brushes](src/music-art.mjs) use these features to control a ridge, waves, a meadow and an [orbital drawing](src/orrery.mjs). Try the same passage with each brush. The drawing can change while the pins stay in place.
- A compact [score and brush description](src/imprint.mjs) fits in a postcard. The receiver can turn the crank, add a line or write a reply. Only the selected musical features travel with it. Earlier cards still open on their original grid.

Try [Trailhead](http://127.0.0.1:4173/?paint=trailhead) in the studio. Its recording yields 25 pins on a C major cylinder. The [MIDI score](examples/Trailhead.mid) includes 38 note events, including simultaneous notes. The box fits 34 of them after it checks the space between pins. Listen for the difference between a melody estimated from sound and the chords written into the score.

## What the instrument computes

- **Image to line.** [horizon.mjs](src/horizon.mjs) searches a 384 × 204 image for a continuous boundary. The path rewards contrast while penalizing abrupt changes. Manual anchors let the artist correct the result. For the demo image the 64-step trace keeps 129 points, up from 58 in the 32-step version. The sample landscape is included for immediate use.
- **Line to pins.** [score.mjs](src/score.mjs) preserves corners and samples along freehand strokes, then intersects each path with 64 angular slots by default and maps its height to 15 steel teeth. A loop can make a chord. The arranger limits each slot to three notes and keeps repeated contacts on a tooth at least four slots apart (three in the 32-step mode), including across the loop seam. The reply gets the closest available tooth within two scale steps, or a rest. Original pin positions are fixed.
- **Mechanism.** [instrument.mjs](src/instrument.mjs) constructs the drum, pins, gears, comb, handle and case in Three.js. A 12-tooth driver meshes with a 48-tooth gear. The contact angle determines tip lift. A damped response follows release. Visible flex is slowed and exaggerated for legibility. This is a kinematic instrument model, with audio synthesized separately at musical frequencies.
- **Sound.** [sound.mjs](src/sound.mjs) generates reproducible decaying modes, a pin transient and short enclosure reflections. The live player queues notes 120 ms ahead on the Web Audio clock. Rendering frames reads the same playhead. A manual turn sounds the pins crossed during the gesture. WAV export uses the same mono samples and stereo positions at 48 kHz.
- **The letter.** [folds.mjs](src/folds.mjs) bends the local paper mesh around a cylindrical arc, preserving surface length. A damped spring relaxes the fold. [songbird.mjs](src/songbird.mjs) animates an origami bird. The hidden seven-note phrase uses notes from the recipient's score.
- **The sky.** [galaxy.mjs](src/galaxy.mjs) renders galactic brightness, dark-lane detail and 23,321 localized peaks from a compact star-map dataset. [starlight.mjs](src/starlight.mjs) overlays the two drawings, lighting the notes as the barrel turns. The projection and color treatment are artistic choices.
- **The paper.** [reader.mjs](src/reader.mjs) finds four targets, corrects perspective and checks up to 960 possible holes, with support for older 480-cell strips. The printed header carries tempo, note count and a CRC-16 over the occupancy grid and metadata. A failed check leaves the current score untouched.

## From a letter to a physical strip

Export a 15-note C-major arrangement. Print the A4 sheet at 100% and check the 50 mm line with a ruler. The guide is 176 × 41 mm with 2 mm rows. Time steps are 2 mm on the 64-step grid and 4 mm on the 32-step grid. Confirm your mechanism's pitch order, paper stock and dimensions against its original strip before punching. The physical feed has **not** been tested on hardware.

For optical playback, photograph the **unpunched** guide in even light with all four targets. A scan restores pitches, positions and tempo. Names, messages, the original pen paths and the two voice identities stay off the strip. A checksum detects many transcription errors, but does not authenticate a letter.

The [round-trip report](examples/round-trip.json) was produced by rendering the actual [PDF](examples/Inkchime-strip.pdf) and decoding it and a separate, digitally tilted JPEG. The original 19 pins and 33 reply pins survive as a single 52-note performance at 84 BPM. Both recovered WAV files matched the original byte for byte in the recorded run.

```sh
# Optional. Put pdftoppm (Poppler), ffmpeg and ffprobe on PATH.
npm run check:paper

# Optional browser test after npm run build. Requires Python and Playwright.
# Use --channel msedge or --channel chrome for an installed browser.
python test/browser_flow.py --channel msedge
```

## Privacy, access and limitations

The production page has no analytics, external fonts or upload endpoints. Photos and music are processed in the browser. A gift can include the drawing, musical features, tuning, finish, names and message. It omits uploaded media and source filenames. Links use a URL fragment. **Anyone with the link or HTML file can read it.** The encoding provides no encryption. Long links may be truncated by messaging software. Use the downloadable HTML when that happens. Share trusted files only.

Refreshing restores the selected starter or the original imported score, including its tuning and tempo. **Restore original** does the same in the studio, and you can undo it. **Resume draft** reopens the last saved drawing when there is one. Erasing and clearing the paper leave the previous drawing available. A reply has a separate **Resume reply** action. The browser keeps these drafts locally when storage is available. Switching languages keeps the work in progress.

**Reset** clears both names and the note in the gift form. You can preview a letter and return to edit it. Reloading clears those fields from the studio. Previous versions stored the fields with the score, so the studio also removes them when reading an old local draft. A shared link or downloaded gift still carries its intended message. Save a gift before refreshing if you want to keep the text.

A WebGL 2 browser gives the full instrument. A simpler canvas version supports drawing and playback when 3D is unavailable. Motion reduction is respected where possible. The browser needs a user gesture to begin audio. Some messaging apps preview HTML as text, so open a saved letter in a browser.

![An Alpine Echo melody lighting up above the lake](examples/night.jpg)

## Build and hosting

`npm run build` produces a self-contained instrument in `dist/index.html` and the optional film sample `dist/media/trailhead.wav`. The sample is fetched only when requested. Opening the HTML directly from disk keeps the instrument offline. Use `npm start` or the portable film companion to audition the sample. The [Amplify configuration](amplify.jsonc) uses `npm ci`, `npm run build` and the `dist` output directory. The [AWS Agent Toolkit record](submission/toolkit-evidence.md) documents the installed Amplify skill, frontend-only initialization and design decisions. No cloud credentials are required for local work.

An authorized account owner can use the [Amplify deployment workflow](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-deployments.html) after checking the application name and selecting the Basic plan. Review the target account before a deploy. The design targets **US$0 per month** while shared usage remains within [Basic allowances](https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html). The app has no per-song inference, storage or API cost.

## Provenance

- Original code, procedural models, drawings and synthesized instrument sounds by the Inkchime project. The mountain sample was generated for this project. “Trailhead” is an original piano miniature supplied as audio and MIDI. June and Sam are fictional correspondents voiced with synthesized speech in the demonstration.
- Star field derived from [Deep Star Maps 2020](https://svs.gsfc.nasa.gov/4851/). **NASA/Goddard Space Flight Center Scientific Visualization Studio. Gaia DR2: ESA/Gaia/DPAC.** We sampled the [8K galactic map](https://svs.gsfc.nasa.gov/vis/a000000/a004800/a004851/starmap_2020_8k_gal.exr), compressed its brightness and color information, and arranged it behind an illustrated landscape. No endorsement is implied. To regenerate the optional catalog from the original EXR, convert it with `ffmpeg -i starmap_2020_8k_gal.exr -f rawvideo -c:v rawvideo -pix_fmt gbrpf16le skyf16.bin` and run `node scripts/sky-catalog.mjs skyf16.bin`. The normal build uses the included catalog.
- Mechanical format references include [music-box-paper](https://github.com/dse/music-box-paper) and [Music Box Strip](https://apps.junho85.pe.kr/music-box-strip/). The recognition format is specific to Inkchime.
- Browser dependencies include [Three.js](https://threejs.org/), [Lucide](https://lucide.dev/), DM Sans, Bricolage Grotesque and IBM Plex Mono via Fontsource. The production HTML embeds the packages' license notices. The [MIT license](LICENSE) covers this project's original software. Third-party materials retain their respective terms.
