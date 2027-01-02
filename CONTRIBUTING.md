# Adding to Thunder Bay

Every building is one small text file in `public/buildings/`. Nothing has to be rebuilt: save the file, reload the page, and it stands in the city.

## With your own AI (no code)
1. Open [the city](https://jandoue.github.io/ThunderBaySimulator/), press **F** to fly, hold **E** and click the house (on a phone: tap it twice): the viewer opens, Esc goes back. Or open [the viewer](https://jandoue.github.io/ThunderBaySimulator/studio.html) and type the address. Nothing to download.
2. Press **Copy prompt** and paste it into any AI that can see pictures, with your photo.
3. Paste the JSON it answers. Drag to look at it from all sides. If something is wrong, tell your AI and paste again.
4. Press **Send to GitHub**. GitHub opens with your file filled in (your JSON is also copied, in case it is not). Press **Propose**, then **Create pull request**. You need a free GitHub account; GitHub makes the copy and the branch for you. Somebody looks at it before it goes into the city, and once it is merged it shows up on the site by itself.

No AI at hand? Open an issue with the **Add or fix a building** form.

## By hand
1. `node server.js`, then open http://localhost:8091/studio.html (Node 18 or newer, nothing to install).
2. Type or edit the JSON in step 3 of the viewer. The format is in [tools/EDITS.md](tools/EDITS.md), with an example.
   Simplest useful file: `name`, `source`, `at` and `walls`. That repaints the building and keeps its measured shape.
3. Save it in `public/buildings/`, run `node tools/buildings.js`, and open a pull request with a screenshot.

## Rules
- Use **your own photos**, or ones with a licence that allows it. Google Street View and other people's photos may not be added to the project.
- Leave out people, number plates and anything private.
- Model what you can see. Say in `source` what you guessed.
- The look is halfway between realistic and cartoony: right proportions and colours, clean shapes, no photo textures on walls.

## Changing how the city is built
| File | What it decides |
|---|---|
| `public/streets.js` | street cross-sections, corners, ramps, where trees, poles and signs may stand |
| `public/ground.js`, `public/materials.js` | painted ground, wall, roof, water and sky looks |
| `public/trees.js` | trees and grass |
| `public/landmarks.js` | large landmarks made in code |
| `public/main.js` | loading, walking, maps |
| `public/studio.js`, `public/prompt.js`, `public/check.js` | model viewer, the prompt for the AI, the checks |

Keep it fast: aim for 60 frames a second on a mid-range graphics card, and add no runtime dependencies to the page.
