# Figures

Placeholder directory for the static figures that will replace the labelled
figure frames on the homepage.

The page currently reserves four figure slots in S5 (Evidence 01–03) and one in
S8, each drawn as a frame with a caption. When a figure is ready:

1. Export it as SVG where possible (crisp at any zoom, small, editable text) or
   as a 2× PNG for raster content.
2. Name it by its number: `fig-01.svg`, `fig-02.svg`, `fig-03.svg`, `fig-04.svg`,
   `case-study.svg`.
3. In `index.html`, replace the frame markup

   ```html
   <div class="fig-frame" style="--fig-ratio:16/9">
     <span class="fig-tag">Figure placeholder 01</span>
     <span class="fig-desc">Tempering versus residual distributional change, token level</span>
   </div>
   ```

   with

   ```html
   <img class="fig-img" src="./assets/figures/fig-01.svg"
        alt="…" width="1200" height="675">
   ```

   keeping `--fig-ratio` on a wrapper if you want the layout not to reflow while
   the image loads.

Guidelines used by the rest of the page, so figures do not look pasted in:

- Background transparent or `#ffffff`; do not use a card, border or shadow.
- Text inside figures at 12–14 px equivalent, in the same face as the page
  (`ui-sans-serif` stack); axis labels and tick labels in `--slate`.
- Series colours: `--blue #33628f` for the primary series, `--amber #a87328`
  for the contrast or intervention series. Grey `--slate` for reference lines.
- No gradients, no drop shadows, no legends with boxes — label series inline.
- `alt` text should state what the figure shows and what it means, not repeat
  the caption. The caption carries provenance: sample size, conditions, status.
